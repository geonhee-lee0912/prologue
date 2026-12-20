import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import type { GalpiMessage, GalpiState } from '@prisma/client';
import { ErrorCode, GALPI_COPY, GALPI_SKIP_TEXT, type GalpiStatusDto, type GalpiTurnResultDto, POLICY, scrubForStorage } from '@prologue/shared';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { GalpiAccessService } from './access.service';
import { replyDelay } from './agent/delay';
import { isSharing, readStoredSignals } from './agent/move';
import { OUTSIDE_FACTS, type OutsideFacts, type OutsideFactsSource } from './agent/outside-facts';
import { decideTalk, GALPI_GATE, type GateInput, type GateOverrides, gateConfig, inputState } from './agent/talk-gate';
import { openThread, today } from './agent/thread';
import { advanceLastUserMessageAt, loadRenderContext, saveGalpiLine, stripUnstorableChars, toMessageDto } from './messages';
import { type CrisisKind, detectCrisis, safetyMessage } from './safety/crisis';
import { truncateCodePoints } from './text';
import { IngestService } from './wiki/ingest.service';

/** 대화 기록 한 쪽의 기본 개수와 상한 */
const HISTORY_PAGE_DEFAULT = 50;
const HISTORY_PAGE_MAX = 100;

/** 받은 말 하나 — 정리·가리기를 마친 것 */
interface Incoming {
  content: string;
  /** 가리기 전 글자 수(코드 포인트) — 짧은 답을 가른다 */
  chars: number;
  skipped: boolean;
  categories: string[];
  crisis: CrisisKind;
  clientId: string | null;
  choiceAnswer: boolean;
  /** 선택지 버튼의 차지 — 말 저장과 같은 트랜잭션에서 한다. 저장이 실패하면 함께 되돌아가고, 저장된 뒤에는 되돌리지 않는다 */
  claim?: { messageId: string; key: string };
}

function isUniqueViolation(error: unknown): boolean {
  return typeof error === 'object' && error !== null && (error as { code?: unknown }).code === 'P2002';
}

/**
 * 갈피와 말 주고받기 — 첫 만남, 받기, 기록 (AI 엔진 문서 5장, 에이전트 설계 13.2).
 * 사용자 말은 저장하고 바로 돌려준다. 갈피의 답은 텀 뒤에 PendingReplyService 가 만든다
 */
@Injectable()
export class ConversationService {
  private readonly logger = new Logger(ConversationService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: GalpiAccessService,
    private readonly ingest: IngestService,
    @Inject(OUTSIDE_FACTS) private readonly facts: OutsideFactsSource,
    @Optional() @Inject(GALPI_GATE) private readonly gate: GateOverrides = {},
  ) {}

  /** 첫 만남 — 처음 한 번만 고정 대사를 놓는다. 두 번 불러도 같은 기록을 돌려준다 (리뷰 2) */
  async start(userId: string, now = new Date()): Promise<GalpiTurnResultDto> {
    await this.access.assertCanTalk(userId);
    if (!(await this.prisma.galpiState.findUnique({ where: { userId } }))) {
      try {
        await this.prisma.$transaction(async (tx) => {
          await tx.galpiState.create({ data: { userId, firstMeetingAt: now } });
          await saveGalpiLine(tx, userId, { kind: 'emoticon', content: 'wave', expression: 'wave' }, now);
          for (const [i, text] of GALPI_COPY.firstMeeting.entries()) {
            await saveGalpiLine(tx, userId, { content: text }, new Date(now.getTime() + i + 1));
          }
        });
      } catch (error) {
        // 동시에 두 번 불리면 GalpiState 의 기본 키가 한쪽만 통과시킨다
        if (!(await this.prisma.galpiState.findUnique({ where: { userId } }))) throw error;
      }
    }
    return this.load(userId, {});
  }

  /** 대화 기록 — 동의를 철회해도 볼 수 있다. after 는 앱의 짧은 주기 조회용이다 */
  async history(userId: string, opts: { before?: string; after?: string; limit?: number }): Promise<GalpiTurnResultDto> {
    await this.access.assertVerified(userId);
    return this.load(userId, opts);
  }

  /** 입력 상태와 갈피가 답을 쓰는 중인지 */
  async status(userId: string, now = new Date()): Promise<GalpiStatusDto> {
    await this.access.assertVerified(userId);
    const state = await this.prisma.galpiState.findUnique({ where: { userId } });
    if (!state) return { input: 'free', writing: false, introReady: false };
    return this.statusOf(state, await this.facts.forUser(userId), now, await this.introReady(userId, state));
  }

  /**
   * 말하기 — 응답의 messages 는 [내 말], 위기면 [내 말, 안전 안내].
   * 같은 clientId 를 다시 보내면(재시도·동시) 처음 저장한 말을 돌려준다. 저장·횟수·예약은 한 번만 한다
   */
  async send(userId: string, input: { text: string; skipped?: boolean; clientId: string }, now = new Date(), random: () => number = Math.random): Promise<GalpiTurnResultDto> {
    await this.access.assertCanTalk(userId);
    const state = await this.started(userId);
    const first = await this.prisma.galpiMessage.findFirst({ where: { userId, clientId: input.clientId } });
    if (first) return this.replay(userId, first, now);

    const skipped = input.skipped === true;
    // 자모를 풀어 쓴 한글(NFD)은 붙인 꼴(NFC)로 맞춘다 — 위기·민감정보 낱말 규칙에 걸리고, 저장도 붙인 꼴로 한다.
    // 짝 없는 서로게이트·널 문자는 저장이 거절돼 500 이 날 수 있으니 먼저 뺀다(뺀 뒤에 다듬어야 가려져 있던 공백도 걷힌다).
    // 글자 수 한도는 코드 포인트로 자른다 — UTF-16 칸으로 자르면 이모지를 반으로 갈라 깨진 글자가 남는다
    const raw = skipped
      ? GALPI_SKIP_TEXT
      : truncateCodePoints(stripUnstorableChars((input.text ?? '').normalize('NFC')).trim(), POLICY.galpi.maxUserMessageLength);
    if (!raw) throw new AppException(ErrorCode.VALIDATION_ERROR, '할 말을 적어 주세요.', HttpStatus.BAD_REQUEST);

    const scrubbed = scrubForStorage(raw);
    const received = await this.receive(
      userId,
      state,
      {
        content: scrubbed.text,
        chars: [...raw].length,
        skipped,
        categories: scrubbed.categories,
        crisis: skipped ? 'none' : detectCrisis(raw),
        clientId: input.clientId,
        choiceAnswer: false,
      },
      now,
      random,
    );
    if ('replay' in received) return this.replay(userId, received.replay, now);
    const ctx = await loadRenderContext(this.prisma, userId);
    return { messages: received.messages.map((m) => toMessageDto(m, ctx)), status: received.status };
  }

  /**
   * 선택지로 고른 답 — 사용자 말로 저장하고 바로 답하게 예약한다 (에이전트 설계 8장).
   * 고를 것은 서버가 검사해 붙였으므로 위기 검사는 하지 않는다. 판정·횟수는 send 와 같다
   */
  async acceptChoice(userId: string, label: string, now = new Date(), claim?: { messageId: string; key: string }): Promise<GalpiMessage> {
    await this.access.assertCanTalk(userId);
    const state = await this.started(userId);
    const scrubbed = scrubForStorage(label);
    const received = await this.receive(
      userId,
      state,
      { content: scrubbed.text, chars: [...label].length, skipped: false, categories: scrubbed.categories, crisis: 'none', clientId: null, choiceAnswer: true, claim },
      now,
      Math.random,
    );
    if ('replay' in received) return received.replay;
    return received.messages[0];
  }

  private async started(userId: string): Promise<GalpiState> {
    const state = await this.prisma.galpiState.findUnique({ where: { userId } });
    if (!state) throw new AppException(ErrorCode.GALPI_NOT_STARTED, '갈피와 첫인사를 먼저 나눠 주세요.', HttpStatus.CONFLICT);
    return state;
  }

  /** 판정 → 저장 → 상태 → 안전 안내 또는 답 예약 (에이전트 설계 9장·13.2) */
  private async receive(
    userId: string,
    state: GalpiState,
    msg: Incoming,
    now: Date,
    random: () => number,
  ): Promise<{ messages: GalpiMessage[]; status: GalpiStatusDto } | { replay: GalpiMessage }> {
    const facts = await this.facts.forUser(userId);
    const day = today(state, now);
    const thread = openThread(state, now);
    const sharing = isSharing(readStoredSignals(state.lastSignals));
    const decision = decideTalk({ ...this.gateInput(state, facts), used: day.dayFreeUsed, thread, sharing });
    if (!decision.accept) {
      throw new AppException(ErrorCode.GALPI_DAILY_LIMIT, '오늘 나눌 수 있는 이야기는 여기까지예요.', HttpStatus.TOO_MANY_REQUESTS);
    }

    // 말 저장·횟수·답 예약은 함께 남거나 함께 사라진다 — 말만 남고 예약이 빠지면 같은 clientId 재시도가 저장된 말만 돌려줘 답이 영영 오지 않는다
    let messages: GalpiMessage[];
    let updated: GalpiState;
    try {
      ({ messages, updated } = await this.prisma.$transaction(async (tx) => {
        if (msg.claim) {
          // 먼저 차지한 요청만 답한다 — 더블 탭·재시도. 저장과 함께 커밋되므로 저장된 답이 두 번 남지 않는다 (PR 14 Codex 5차)
          const claimed = await tx.galpiMessage.updateMany({
            where: { id: msg.claim.messageId, userId, answeredKey: null },
            data: { answeredKey: msg.claim.key },
          });
          if (claimed.count === 0) throw new AppException(ErrorCode.QUICK_REPLY_INVALID, '이미 답한 질문이에요.', HttpStatus.CONFLICT);
        }
        // 행을 잠그고 최신 상태를 읽는다 — 실제 DB 에서는 겹친 요청·답 저장이 여기서 차례를 기다린다.
        // 묶음의 첫 말인지·날이 바뀌었는지는 트랜잭션 밖에서 읽은 state 로 정하지 않는다 (PR 14 Codex 3차)
        const short = !msg.choiceAnswer && msg.chars <= POLICY.galpi.agent.shortAnswerChars;
        const locked = await tx.galpiState.update({
          where: { userId },
          data: {
            unansweredProactive: 0,
            ...(msg.skipped ? {} : { userTurns: { increment: 1 }, turnsSinceIngest: { increment: 1 }, shortAnswerStreak: short ? { increment: 1 } : 0 }),
            ...(thread === null ? { threadOpener: 'user' as const } : {}),
            threadAt: now,
          },
        });
        // 저장 시각은 저장 순서를 따른다 — 요청이 지연돼 뒤늦게 저장돼도 이미 저장된 말(답한 구간 포함)보다 뒤에 놓여 다음 답에 든다 (PR 14 Codex 4차)
        const newest = await tx.galpiMessage.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } });
        const at = new Date(Math.max(now.getTime(), (newest?.createdAt.getTime() ?? 0) + 1, (locked.answeredThrough?.getTime() ?? 0) + 1));
        const saved = await tx.galpiMessage.create({
          data: {
            userId,
            sender: 'user',
            kind: 'text',
            content: msg.content,
            skipped: msg.skipped,
            sensitiveCategories: msg.categories,
            clientId: msg.clientId,
            createdAt: at,
          },
        });
        await advanceLastUserMessageAt(tx, userId, at);
        const fresh = today(locked, now);
        if (locked.dayKey !== fresh.dayKey) {
          // 날이 바뀌었다 — 하루 횟수를 한 번만 새로 시작한다(겹친 요청 중 옛 날짜에 맞는 하나만 바꾼다)
          await tx.galpiState.updateMany({ where: { userId, dayKey: locked.dayKey }, data: { dayKey: fresh.dayKey, dayBatches: 0, dayFreeUsed: 0 } });
        }

        const messages = [saved];
        let firstOfBatch: boolean;
        if (msg.crisis !== 'none') {
          // 위기면 텀 없이 안전 안내 — 기다리던 답도 거둔다
          firstOfBatch = locked.replyDueAt === null;
          messages.push(await saveGalpiLine(tx, userId, { content: safetyMessage(msg.crisis), safety: true }, new Date(at.getTime() + 1)));
          await tx.galpiState.update({
            where: { userId },
            data: { replyDueAt: null, replyTier: null, replyChoiceAnswer: false, answeredThrough: at },
          });
        } else {
          const delay = replyDelay({ choiceAnswer: msg.choiceAnswer, sharing, dayBatches: fresh.dayBatches + 1, now }, random);
          // 답한 곳(answeredThrough)이 없던 계정은 예약 때 마지막 갈피 말로 정해 둔다 — 기다리는 동안 고정 버튼의 갈피 확인 답이
          // 생겨도 묶음의 시작이 그 뒤로 밀려 앞서 보낸 말이 빠지지 않게 (PR 14 Codex 6차)
          const lastGalpi = locked.answeredThrough
            ? null
            : await tx.galpiMessage.findFirst({ where: { userId, sender: 'galpi' }, orderBy: { createdAt: 'desc' } });
          // 기다리는 답이 없을 때 예약을 차지한 요청만 묶음의 첫 말이다 — 이미 기다리는 답이 있으면 같은 묶음에 모인다
          const claimed = await tx.galpiState.updateMany({
            where: { userId, replyDueAt: null },
            data: {
              replyDueAt: new Date(now.getTime() + delay.ms),
              replyTier: delay.tier,
              replyChoiceAnswer: msg.choiceAnswer,
              ...(lastGalpi ? { answeredThrough: lastGalpi.createdAt } : {}),
            },
          });
          firstOfBatch = claimed.count === 1;
          if (!firstOfBatch && msg.choiceAnswer && locked.replyDueAt) {
            // 기다리는 답이 있어도 선택지 답은 바로 — 더 이른 쪽으로 당기고 선택지 답이 섞였다고 표시한다 (설계 7.1, PR 14 Codex 4차).
            // 마침 답을 쓰는 중(임대)이었으면 그 답은 저장 전 임대 확인에서 버려지고, 선택지 답까지 넣어 다시 쓴다
            const due = new Date(now.getTime() + delay.ms);
            await tx.galpiState.updateMany({
              where: { userId, replyDueAt: locked.replyDueAt },
              data: { ...(due < locked.replyDueAt ? { replyDueAt: due, replyTier: delay.tier } : {}), replyChoiceAnswer: true },
            });
          }
        }
        // 묶음의 첫 말만 오늘 주고받은 수로 센다
        const updated = await tx.galpiState.update({
          where: { userId },
          data: { dayBatches: { increment: firstOfBatch ? 1 : 0 }, dayFreeUsed: { increment: firstOfBatch && decision.counts ? 1 : 0 } },
        });
        return { messages, updated };
      }));
    } catch (error) {
      // 같은 clientId 가 동시에 왔다 — 먼저 저장된 쪽이 남는다
      if (msg.clientId && isUniqueViolation(error)) {
        const first = await this.prisma.galpiMessage.findFirst({ where: { userId, clientId: msg.clientId } });
        if (first) return { replay: first };
      }
      throw error;
    }

    if (!updated.knownAt && updated.turnsSinceIngest >= POLICY.galpi.ingest.userTurnsPerChunk) {
      void this.ingest.runForUser(userId).catch(() => this.logger.warn(`inline ingest failed user=${userId}`));
    }
    const latest = (await this.prisma.galpiState.findUnique({ where: { userId } })) ?? updated;
    return { messages, status: this.statusOf(latest, facts, now, await this.introReady(userId, latest)) };
  }

  private gateInput(state: GalpiState, facts: OutsideFacts): Omit<GateInput, 'used' | 'thread' | 'sharing'> {
    const { gathering, limit } = gateConfig(this.gate);
    return { gathering, facts, known: state.knownAt !== null, limit };
  }

  /** 준비 끝 말이 있는가 — 알게 되기 전에는 있을 수 없어 읽지 않는다 */
  private async introReady(userId: string, state: GalpiState): Promise<boolean> {
    if (!state.knownAt) return false;
    const ready = await this.prisma.galpiMessage.findFirst({ where: { userId, sender: 'galpi', quickReply: { path: ['type'], equals: 'intro_ready' } } });
    return ready !== null;
  }

  private statusOf(state: GalpiState, facts: OutsideFacts, now: Date, introReady: boolean): GalpiStatusDto {
    const input = inputState({
      ...this.gateInput(state, facts),
      used: today(state, now).dayFreeUsed,
      thread: openThread(state, now),
      sharing: isSharing(readStoredSignals(state.lastSignals)),
    });
    return { input, writing: state.replyDueAt !== null, introReady };
  }

  /** 다시 보낸 말 — 처음 저장한 말과 지금 상태 */
  private async replay(userId: string, first: GalpiMessage, now: Date): Promise<GalpiTurnResultDto> {
    const state = await this.started(userId);
    const ctx = await loadRenderContext(this.prisma, userId);
    return { messages: [toMessageDto(first, ctx)], status: this.statusOf(state, await this.facts.forUser(userId), now, await this.introReady(userId, state)) };
  }

  private async load(userId: string, opts: { before?: string; after?: string; limit?: number }): Promise<GalpiTurnResultDto> {
    // 1~100 의 정수만 받는다. 0·음수·소수·NaN 은 기본값 — 음수 take 는 거꾸로 읽고 NaN 은 질의가 거절돼 500 이 된다
    const limit =
      opts.limit !== undefined && Number.isInteger(opts.limit) && opts.limit > 0 ? Math.min(opts.limit, HISTORY_PAGE_MAX) : HISTORY_PAGE_DEFAULT;
    const ctx = await loadRenderContext(this.prisma, userId);
    if (opts.after) {
      const anchor = await this.prisma.galpiMessage.findFirst({ where: { id: opts.after, userId } });
      // 없는 자리(지워졌거나 남의 것)는 이어 볼 것이 없다
      if (!anchor) return { messages: [] };
      const rows = await this.prisma.galpiMessage.findMany({ where: { userId, createdAt: { gt: anchor.createdAt } }, orderBy: { createdAt: 'asc' }, take: limit });
      return { messages: rows.map((m) => toMessageDto(m, ctx)) };
    }
    let beforeAt: Date | undefined;
    if (opts.before) {
      const anchor = await this.prisma.galpiMessage.findFirst({ where: { id: opts.before, userId } });
      // 없는 자리(지워졌거나 남의 것)는 그 앞에 볼 것이 없다는 뜻이다. before 를 무시하고 가장 최근 쪽을 주면 앞쪽을 보던 화면에 같은 말이 또 붙는다
      if (!anchor) return { messages: [] };
      beforeAt = anchor.createdAt;
    }
    const rows = await this.prisma.galpiMessage.findMany({
      where: { userId, ...(beforeAt ? { createdAt: { lt: beforeAt } } : {}) },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });
    rows.reverse();
    // 첫 페이지에 답하지 않은 지역 확인 카드가 창 밖이면 함께 준다 — 카드를 무시하고 오래 이야기해도 소개 준비가 막히지 않게 (소개 준비 연결 설계)
    if (!beforeAt) {
      const open = await this.prisma.galpiMessage.findFirst({
        where: { userId, sender: 'galpi', answeredKey: null, quickReply: { path: ['type'], equals: 'meeting_area' } },
      });
      if (open && !rows.some((m) => m.id === open.id)) rows.unshift(open);
    }
    return { messages: rows.map((m) => toMessageDto(m, ctx)) };
  }
}
