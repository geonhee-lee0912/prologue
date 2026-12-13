import { Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { GalpiMessage, GalpiState, Prisma } from '@prisma/client';
import { GALPI_COPY, LLM_PROVIDER, type LlmProvider, POLICY, type QuickReplySpec } from '@prologue/shared';
import { describeError } from '../common/describe-error';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { GalpiAccessService } from './access.service';
import { isLateNight } from './agent/delay';
import { chooseMove, isSharing, type Move, movesAsks, type Phase, readStoredSignals, storedSignals } from './agent/move';
import { OUTSIDE_FACTS, type OutsideFactsSource } from './agent/outside-facts';
import { pitchDue } from './agent/pitch';
import { validChoice, validSchedules } from './agent/schedules';
import { GALPI_GATE, type GateOverrides, gateConfig, unlimited } from './agent/talk-gate';
import { openThread, today } from './agent/thread';
import { shouldOfferCasual } from './casual-offer';
import { type GalpiLine, loadRenderContext, saveGalpiLine } from './messages';
import { GalpiNotifier } from './notifier';
import { buildReplyMessages, type TurnDirection } from './prompt/reply-prompt';
import { type ParsedReply, QUIET_SIGNALS } from './reply';
import { completeReply, loadReplyInput } from './reply-llm';
import { type CrisisKind, safetyMessage } from './safety/crisis';
import { kstDateKey } from './time';
import { WikiService, type WikiSnapshot } from './wiki/wiki.service';

const MINUTE = 60_000;

/**
 * LLM 이 실패하거나 쓸 수 없는 답을 두 번 냈을 때의 대체 답 (리뷰 1).
 * 버려진 답이 알린 위기 신호(crisis)는 그대로 실어, 대체 문장 뒤에도 안전 안내가 붙게 한다
 */
function fallbackReply(crisis: CrisisKind): ParsedReply {
  return {
    bubbles: [{ text: GALPI_COPY.fallback, expression: 'thinking' }],
    quickReply: null,
    choice: null,
    signals: { userUsedCasual: false, crisis, ...QUIET_SIGNALS },
  };
}

/** 이번 수에 맞는 모양인지 — 어긋나면 모델에게 줄 고칠 말. 한 번 다시 쓰게 한다 (실제 GPT-6 Luna 평가 12-13) */
function shapeFor(move: Move): (reply: ParsedReply) => string | null {
  if (move === 'choice') return (r) => (validChoice(r.choice, move) ? null : 'choice 에 그 사람이 할 법한 답 2~4개를 꼭 채운다.');
  if (move === 'react' || move === 'close') return (r) => (r.bubbles.some((b) => /[?？]/.test(b.text)) ? '질문하지 않고 물음표 없이 끝낸다.' : null);
  return () => null;
}

/** 이미 답한 칸에 대한 버튼은 버린다 */
function validQuickReply(spec: QuickReplySpec | null, snapshot: WikiSnapshot): QuickReplySpec | null {
  if (!spec?.fact) return null;
  const fact = snapshot.facts[spec.fact];
  if (spec.type === 'condition_permission') return fact?.letterAllowed == null ? spec : null;
  if (spec.type === 'practical') return fact?.value ? null : spec;
  return null;
}

/**
 * 때가 된 갈피 답 만들기 (에이전트 설계 13.2) — 2초마다 galpi.scheduler 가 부른다.
 * reply_due_at 을 임대 시각으로 바꿔 차지하고(서버가 여러 대여도 한 번만), 서버가 고른 수로 답을 받아,
 * 답 저장과 대기 해제를 한 트랜잭션에서 한다. 그 사이 새 말이 왔으면 다음 묶음으로 다시 예약한다
 */
@Injectable()
export class PendingReplyService {
  private readonly logger = new Logger(PendingReplyService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
    private readonly access: GalpiAccessService,
    private readonly wiki: WikiService,
    private readonly notifier: GalpiNotifier,
    @Inject(OUTSIDE_FACTS) private readonly facts: OutsideFactsSource,
    @Optional() @Inject(GALPI_GATE) private readonly gate: GateOverrides = {},
  ) {}

  /** 때가 된 답을 만든 수. 몇 사람씩 동시에 만든다 */
  async runDue(now = new Date(), random: () => number = Math.random): Promise<number> {
    const agent = POLICY.galpi.agent;
    const due = await this.prisma.galpiState.findMany({
      where: { replyDueAt: { lte: now } },
      orderBy: { replyDueAt: 'asc' },
      take: agent.replyTickBatch,
    });
    // 지금 시각 — 처리에 걸린 실제 시간만큼 now 에서 흐른다(임대·저장 시각이 늦게 처리된 줄 때문에 과거가 되지 않게)
    const started = Date.now();
    const clock = () => new Date(now.getTime() + (Date.now() - started));
    let made = 0;
    let next = 0;
    const worker = async () => {
      while (next < due.length) {
        const row = due[next++];
        try {
          if (await this.replyTo(row, clock, random)) made += 1;
        } catch (error) {
          // 임대는 그대로 둔다 — 기한이 지나면 다시 만든다. 로그에는 userId 와 오류 종류만 (CLAUDE.md 10.3)
          this.logger.warn(`galpi reply failed user=${row.userId} error=${describeError(error)}`);
        }
      }
    };
    await Promise.all(Array.from({ length: Math.min(agent.replyConcurrency, due.length) }, worker));
    return made;
  }

  private async replyTo(row: GalpiState, clock: () => Date, random: () => number): Promise<boolean> {
    const agent = POLICY.galpi.agent;
    const userId = row.userId;
    const now = clock();
    const lease = new Date(now.getTime() + agent.replyLeaseMs);
    const claimed = await this.prisma.galpiState.updateMany({ where: { userId, replyDueAt: row.replyDueAt }, data: { replyDueAt: lease } });
    if (claimed.count === 0) return false;
    const clear = { replyDueAt: null, replyTier: null, replyChoiceAnswer: false };
    try {
      await this.access.assertCanTalk(userId);
    } catch (error) {
      if (!(error instanceof AppException)) throw error;
      // 동의를 철회했거나 더 대화할 수 없다 — 답을 만들지 않고 대기를 지운다
      await this.prisma.galpiState.updateMany({ where: { userId, replyDueAt: lease }, data: clear });
      return false;
    }

    const state = await this.prisma.galpiState.findUnique({ where: { userId } });
    const batchUntil = state?.lastUserMessageAt;
    if (!state || !batchUntil) {
      await this.prisma.galpiState.updateMany({ where: { userId, replyDueAt: lease }, data: clear });
      return false;
    }

    // 이번 묶음 — 답한 곳(answeredThrough, 없으면 마지막 갈피 말) 뒤부터 상태에 오른 마지막 말(batchUntil)까지.
    // 그 뒤에 저장된 말은 다음 묶음이다
    const lastGalpi = state.answeredThrough
      ? null
      : await this.prisma.galpiMessage.findFirst({ where: { userId, sender: 'galpi' }, orderBy: { createdAt: 'desc' } });
    const from = state.answeredThrough ?? lastGalpi?.createdAt ?? null;
    const batch = await this.prisma.galpiMessage.findMany({
      where: { userId, sender: 'user', createdAt: { ...(from ? { gt: from } : {}), lte: batchUntil } },
      orderBy: { createdAt: 'asc' },
    });
    if (batch.length === 0) {
      // 답할 말이 없다 — LLM 을 부르지 않는다
      await this.prisma.galpiState.updateMany({ where: { userId, replyDueAt: lease }, data: clear });
      return false;
    }
    const skipped = batch.some((m) => m.skipped);
    const sensitive = batch.some((m) => m.sensitiveCategories.length > 0);
    const batchChars = batch.filter((m) => !m.skipped).reduce((n, m) => n + [...m.content].length, 0);

    const facts = await this.facts.forUser(userId);
    const { gathering, limit } = gateConfig(this.gate);
    const known = state.knownAt !== null;
    const signals = readStoredSignals(state.lastSignals);
    const sharing = isSharing(signals);
    const used = today(state, now).dayFreeUsed;
    const limited = !unlimited({ gathering, facts, known, limit });
    const limitClose = limited && openThread(state, now) === 'user' && used >= (limit as number) && !sharing;
    const canPitch = pitchDue({
      gathering,
      facts,
      known,
      pitchLastAt: state.pitchLastAt,
      pitchRestUntil: state.pitchRestUntil,
      sensitiveJustNow: sensitive,
      sharing,
      now,
    });
    const phase: Phase =
      !state.firstDayClosedAt && kstDateKey(state.firstMeetingAt) === kstDateKey(now) ? 'first_day' : known ? 'known' : 'knowing';

    const move = chooseMove({
      phase,
      batchChars,
      choiceAnswer: state.replyChoiceAnswer,
      skipped,
      sensitiveJustNow: sensitive,
      signals,
      shortAnswerStreak: state.shortAnswerStreak,
      followUpCount: state.followUpCount,
      galpiQuestionStreak: state.galpiQuestionStreak,
      turnsSinceChoice: state.turnsSinceChoice,
      lateNight: isLateNight(now),
      firstDayCloseDue: now.getTime() - state.firstMeetingAt.getTime() >= agent.firstDayCloseAfterMinutes * MINUTE,
      limitClose,
      pitchDue: canPitch,
    });
    const turn: TurnDirection = {
      move,
      firstDayClose: move === 'close' && phase === 'first_day',
      busyReason: state.replyTier === 'long' ? GALPI_COPY.busyReasons[Math.floor(random() * GALPI_COPY.busyReasons.length)] : null,
      limitClose: limitClose && move === 'close',
      today: kstDateKey(now),
    };

    const ctx = await loadRenderContext(this.prisma, userId);
    const flags = { sensitiveJustNow: sensitive, skipped };
    const { input, snapshot, numbered } = await loadReplyInput({ prisma: this.prisma, wiki: this.wiki }, userId, state, ctx.displayName, flags, { from, until: batchUntil });
    const { reply, crisis } = await completeReply(
      this.llm,
      { userId, purpose: 'reply', messages: buildReplyMessages({ ...input, turn }) },
      undefined,
      shapeFor(move),
    );
    const parsed = reply ?? fallbackReply(crisis);
    const llmCrisis = parsed.signals.crisis;

    const button = llmCrisis === 'none' ? this.button(parsed, move, snapshot) : null;
    const pitched = button?.type === 'membership_pitch';
    const announce =
      !state.limitAnnouncedAt &&
      limited &&
      state.knownAt !== null &&
      now.getTime() - state.knownAt.getTime() >= POLICY.galpi.casualOfferDelayMinutes * MINUTE;
    const schedules = reply ? validSchedules(parsed.signals.schedules, now) : [];
    // 일정의 출처 — 모델이 알린 번호의 말, 없거나 묶음 밖이면 마지막 말
    const lastId = batch.at(-1)?.id;
    const sourced = schedules.flatMap((s) => {
      const sourceMessageId = (s.msg ? numbered[s.msg - 1] : undefined) ?? lastId;
      return sourceMessageId ? [{ ...s, sourceMessageId }] : [];
    });

    const saved: GalpiMessage[] = [];
    const committed = await this.prisma.$transaction(async (tx) => {
      // 임대를 아직 쥐고 있을 때만 남긴다 — 위기 말이 대기를 거뒀거나, 임대가 지나 다른 서버가 가져갔으면 만든 답은 버린다.
      // 이 갱신이 행을 잠가 해제까지 다른 요청의 상태 갱신을 기다리게 한다
      const held = await tx.galpiState.updateMany({ where: { userId, replyDueAt: lease }, data: { replyDueAt: lease } });
      if (held.count === 0) return false;
      // 답은 지금 있는 사용자 말 모두의 뒤에 놓는다 — 앱은 마지막으로 받은 말 뒤를 조회한다
      const newest = await tx.galpiMessage.findFirst({ where: { userId, sender: 'user' }, orderBy: { createdAt: 'desc' } });
      let at = Math.max(clock().getTime(), batchUntil.getTime(), newest?.createdAt.getTime() ?? 0);
      const say = async (line: GalpiLine) => {
        at += 1;
        saved.push(await saveGalpiLine(tx, userId, line, new Date(at)));
      };

      for (const [i, bubble] of parsed.bubbles.entries()) {
        const isLast = i === parsed.bubbles.length - 1;
        await say({ content: bubble.text, expression: bubble.expression, quickReply: isLast ? button : null });
      }
      if (llmCrisis !== 'none') await say({ content: safetyMessage(llmCrisis), safety: true });

      // 다 찬 대화를 맺을 때 — 담백한 안내, 이어서 꺼낼 수 있으면 구독 이야기 (필요한 순간, 12장)
      let limitPitched = false;
      if (turn.limitClose && llmCrisis === 'none') {
        await say({ content: GALPI_COPY.dailyLimitClose });
        if (canPitch && !pitched) {
          await say({ content: GALPI_COPY.limitPitch, quickReply: { type: 'membership_pitch' } });
          limitPitched = true;
        }
      }
      if (announce && llmCrisis === 'none') await say({ content: GALPI_COPY.dailyLimitAnnounce });

      if (
        shouldOfferCasual({
          speechLevel: state.speechLevel,
          casualOfferedAt: state.casualOfferedAt,
          knownAt: state.knownAt,
          userUsedCasual: parsed.signals.userUsedCasual,
          sensitiveJustNow: sensitive,
          crisis: llmCrisis !== 'none',
          skipped,
          replyAsked: parsed.bubbles.some((b) => /[?？]/.test(b.text)),
          now,
        })
      ) {
        // 한 번만 — 두 요청이 겹쳐 둘 다 아직 안 꺼냈다고 봐도, 먼저 차지한 쪽만 말을 놓자고 한다 (리뷰 2)
        const offered = await tx.galpiState.updateMany({ where: { userId, casualOfferedAt: null }, data: { casualOfferedAt: now } });
        if (offered.count > 0) await say({ content: GALPI_COPY.speechOffer, quickReply: { type: 'speech_level' } });
      }

      if (sourced.length > 0) await this.saveSchedules(tx, userId, sourced, now);

      const data: Prisma.GalpiStateUpdateInput = {
        lastSignals: storedSignals(parsed.signals),
        followUpCount: move === 'follow' ? { increment: 1 } : 0,
        galpiQuestionStreak: movesAsks(move) ? { increment: 1 } : 0,
        turnsSinceChoice: button?.type === 'choice' ? 0 : { increment: 1 },
        ...(move === 'close' ? { threadOpener: null } : {}),
        ...(turn.firstDayClose ? { firstDayClosedAt: now } : {}),
        ...(pitched || limitPitched ? { pitchLastAt: now } : {}),
        ...(announce && llmCrisis === 'none' ? { limitAnnouncedAt: now } : {}),
      };
      await tx.galpiState.update({ where: { userId }, data });

      // 해제 — 답을 만드는 사이 새 말이 왔으면(lastUserMessageAt 이 바뀜) 다음 묶음으로 다시 예약한다
      const released = await tx.galpiState.updateMany({
        where: { userId, replyDueAt: lease, lastUserMessageAt: batchUntil },
        data: { ...clear, answeredThrough: batchUntil },
      });
      if (released.count === 0) {
        await tx.galpiState.updateMany({
          where: { userId, replyDueAt: lease },
          data: {
            replyDueAt: new Date(clock().getTime() + agent.delayMs.normal),
            replyTier: 'normal',
            replyChoiceAnswer: false,
            answeredThrough: batchUntil,
          },
        });
      }
      return true;
    });
    if (!committed) return false;

    if (state.replyTier === 'long' && saved[0]) await this.notifier.notify(userId, saved[0], 'reply');
    return true;
  }

  /** 마지막 말풍선의 버튼 — 조건·실용 정보 → 선택지 → 구독 이야기 순 */
  private button(parsed: ParsedReply, move: Move, snapshot: WikiSnapshot): QuickReplySpec | null {
    const fact = validQuickReply(parsed.quickReply, snapshot);
    if (fact) return fact;
    const options = validChoice(parsed.choice, move);
    if (options) return { type: 'choice', options };
    return move === 'pitch' ? { type: 'membership_pitch' } : null;
  }

  /** 일정 — 같은 할 일·끝날이 있으면 건너뛰고, 활성 일정이 상한이면 더 남기지 않는다 (10.3) */
  private async saveSchedules(
    tx: Pick<PrismaService, 'galpiSchedule'>,
    userId: string,
    schedules: { what: string; dueFrom: Date; dueTo: Date; sourceMessageId: string }[],
    now: Date,
  ): Promise<void> {
    const todayDate = new Date(`${kstDateKey(now)}T00:00:00Z`);
    let active = await tx.galpiSchedule.count({ where: { userId, dueTo: { gte: todayDate } } });
    for (const s of schedules) {
      if (active >= POLICY.galpi.agent.scheduleMaxActive) return;
      const same = await tx.galpiSchedule.findMany({ where: { userId, what: s.what, dueTo: s.dueTo }, take: 1 });
      if (same.length > 0) continue;
      await tx.galpiSchedule.create({ data: { userId, what: s.what, dueFrom: s.dueFrom, dueTo: s.dueTo, sourceMessageId: s.sourceMessageId } });
      active += 1;
    }
  }
}
