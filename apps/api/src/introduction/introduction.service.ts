import { Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { GalpiMessage, Introduction, Prisma } from '@prisma/client';
import { attendanceAnswerUntil, attendanceAskDay, decodeChoice, GALPI_COPY, LLM_PROVIDER, type LlmProvider, MEETING_COPY, POLICY, PROFILE_ITEMS, type ProfileItemKey, pseudonymize, redactContacts, type WikiPageKey } from '@prologue/shared';
import { describeError } from '../common/describe-error';
import { orderedAt, saveGalpiLine } from '../galpi/messages';
import { GalpiNotifier } from '../galpi/notifier';
import { profileLines } from '../galpi/prompt/reply-prompt';
import { WikiService } from '../galpi/wiki/wiki.service';
import { PrismaService } from '../prisma/prisma.service';
import { judgeMatch, type MatchPerson, type SideText } from './match-llm';
import { lapsedOutcome, restoredConnectedAt } from './room-rules';
import { type Conduct, loadConduct, noShowPaused } from './conduct-facts';
import { longWaitSince, slowedNow, slowRanges, undelivered } from './conduct-rules';
import { ageAt, canReceive, type History, kstDayStart, kstWeekStart, type Member, mutualFit, queueOrder } from './rules';
import { cancelFutureAppointments } from './appointment-cancel';

const HOUR_MS = 3_600_000;
/** 짝 판단에 넘기는 서고 장 — 다음에 꺼낼 것은 넘기지 않는다 */
const MATCH_PAGES: WikiPageKey[] = ['now', 'people', 'relationship', 'met', 'attraction'];
/** 한 사람의 서고 문장 수 상한 (최근 것부터) — 프롬프트 길이를 묶는다 */
/** 장마다 최근 몇 문장 — 다섯 장 × 8 = 40. 한 장이 많아도 다른 장이 밀려 빠지지 않는다 */
const MAX_CLAIMS_PER_PAGE = 8;
/** 만료 알림 (남은 시간) — 작은 것부터 본다 */
const REMINDERS = [12, 24] as const;

type Tx = Prisma.TransactionClient;

interface Candidate extends Member {
  displayName: string | null;
  religionAllowed: boolean;
  /** 오래 기다린 사람이 된 때 (무시·노쇼·기다림 설계 6.3) */
  longWaitSince: Date | null;
}

/** 편지·차단 기록 — 상대가 할 일을 하지 않아 닫힌 편지는 상한과 지난 편지에서 뺀다 (무시·노쇼·기다림 설계 6.1) */
export function historyOf(conduct: Conduct, now: Date): History & { lastLetterAt: Date | null } {
  const dayStart = kstDayStart(now);
  const weekStart = kstWeekStart(now);
  const received = conduct.facts.filter((f) => !undelivered(f));
  return {
    unanswered: conduct.facts.some((f) => f.status === 'open' && f.mine.answer === null),
    lettersToday: received.filter((f) => f.sentAt >= dayStart).length,
    lettersThisWeek: received.filter((f) => f.sentAt >= weekStart).length,
    pairedWith: new Set(conduct.facts.map((f) => f.partnerId)),
    blockedWith: new Set(conduct.safety.blocks.map((b) => b.partnerId)),
    lastLetterAt: received.reduce<Date | null>((last, f) => (!last || f.sentAt > last ? f.sentAt : last), null),
  };
}

/** 편지가 닫히면 보여 주던 글을 지운다 — 근거 문장 ID 는 설명 요청 대응을 위해 남긴다 (설계 5·8.5장) */
export async function clearClosedText(tx: Pick<Tx, 'introductionSide'>, introductionId: string): Promise<void> {
  await tx.introductionSide.updateMany({ where: { introductionId }, data: { why: null, offPreference: null, stories: [] } });
}

/** 갈피 말 한 줄을 대화 맨 끝에 놓는다 */
/** 판정 전에 서로 수락한 시각을 채운다 — 이 기능 전에 연결된 편지 (room-rules restoredConnectedAt) */
async function withConnectedAt(db: Pick<Tx, 'introductionSide'>, intro: Introduction): Promise<Introduction> {
  if (intro.connectedAt) return intro;
  const sides = await db.introductionSide.findMany({ where: { introductionId: intro.id } });
  return { ...intro, connectedAt: restoredConnectedAt(intro, sides) };
}

export async function appendGalpiLine(tx: Pick<Tx, 'galpiMessage'>, userId: string, content: string, now: Date): Promise<GalpiMessage> {
  return saveGalpiLine(tx, userId, { content }, await orderedAt(tx, userId, now));
}

/**
 * 소개 엔진 — 매시 한 번 (소개 엔진과 편지 설계 4장).
 * 만료·알림은 늘 돌고, 짝 찾기는 INTRODUCTIONS_OPEN=true 일 때만 돈다
 */
@Injectable()
export class IntroductionService {
  private readonly logger = new Logger(IntroductionService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(LLM_PROVIDER) private readonly llm: LlmProvider,
    private readonly notifier: GalpiNotifier,
    private readonly wiki: WikiService,
    private readonly config: ConfigService,
  ) {}

  /** 만든 편지 수 */
  async runOnce(now = new Date()): Promise<number> {
    await this.closeExpired(now);
    await this.closeCutOff(now);
    await this.judgeLapsed(now);
    await this.remind(now);
    await this.askAttendance(now);
    if (this.config.get<string>('INTRODUCTIONS_OPEN') !== 'true') return 0;
    return this.match(now);
  }

  async closeExpired(now: Date): Promise<void> {
    const due = await this.prisma.introduction.findMany({ where: { status: 'open', expiresAt: { lte: now } } });
    for (const intro of due) {
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.introduction.updateMany({ where: { id: intro.id, status: 'open' }, data: { status: 'expired', closedAt: now, closedReason: 'expired' } });
        if (count === 0) return;
        await clearClosedText(tx, intro.id);
        const sides = await tx.introductionSide.findMany({ where: { introductionId: intro.id } });
        for (const mine of sides) {
          const theirs = sides.find((s) => s.userId !== mine.userId);
          const silent = theirs && undelivered({ status: 'expired', closedReason: 'expired', mine, theirs });
          await appendGalpiLine(tx, mine.userId, silent ? GALPI_COPY.letter.partnerSilent : GALPI_COPY.letter.expired, now);
        }
      });
    }
  }

  /**
   * 첫인사·첫 답장 기한이 지난 대화의 결과를 남긴다 (사람과의 대화 설계 5장). 결과는 기한 시각으로 — 회차가 늦어도 같다.
   * 갈피 줄·알림은 없다(무시의 결과는 ④). 보내기와 겹쳐도 결과가 비어 있을 때만 쓴다
   */
  async judgeLapsed(now: Date): Promise<void> {
    const live = await this.prisma.introduction.findMany({ where: { status: 'connected', outcome: null } });
    for (const intro of live) {
      if (!lapsedOutcome(await withConnectedAt(this.prisma, intro), now)) continue;
      await this.prisma.$transaction(async (tx) => {
        await tx.introduction.updateMany({ where: { id: intro.id, status: 'connected' }, data: { status: 'connected' } });
        const fresh = await tx.introduction.findUnique({ where: { id: intro.id } });
        const lapsed = fresh && fresh.status === 'connected' ? lapsedOutcome(await withConnectedAt(tx, fresh), now) : null;
        if (lapsed) await tx.introduction.updateMany({ where: { id: intro.id, outcome: null }, data: { outcome: lapsed.outcome, outcomeAt: lapsed.at } });
      });
    }
  }

  /**
   * 차단(어느 쪽이든)·탈퇴·정지로 끊긴 열린·연결된 편지를 닫는다. 이유는 어디에도 보이지 않고 갈피 줄도 없다.
   * 회차 사이에는 편지 쪽(letters.service cutOff)이 닫힌 것으로 다룬다
   */
  async closeCutOff(now: Date): Promise<void> {
    const live = await this.prisma.introduction.findMany({ where: { status: { in: ['open', 'connected'] } } });
    if (!live.length) return;
    const ids = [...new Set(live.flatMap((i) => [i.userAId, i.userBId]))];
    const [active, blocks] = await Promise.all([
      this.prisma.user.findMany({ where: { id: { in: ids }, status: 'active' }, select: { id: true } }),
      this.prisma.block.findMany({ where: { blockerId: { in: ids } } }),
    ]);
    const activeIds = new Set(active.map((u) => u.id));
    const blocked = new Set(blocks.map((b) => [b.blockerId, b.blockedId].sort().join(' ')));
    for (const intro of live) {
      if (activeIds.has(intro.userAId) && activeIds.has(intro.userBId) && !blocked.has([intro.userAId, intro.userBId].sort().join(' '))) continue;
      await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.introduction.updateMany({
          where: { id: intro.id, status: { in: ['open', 'connected'] } },
          data: { status: 'expired', closedAt: now, closedReason: 'cutoff' },
        });
        if (count === 0) return;
        await clearClosedText(tx, intro.id);
        await cancelFutureAppointments(tx, intro.id, now);
        // 결과가 나기 전에 끊긴 대화 — 기한이 이미 지났으면 그 결과, 아니면 따로 검토 (사람과의 대화 설계 5장, Codex 12-21)
        if (intro.status === 'connected' && !intro.outcome) {
          const lapsed = lapsedOutcome(await withConnectedAt(tx, intro), now);
          await tx.introduction.updateMany({
            where: { id: intro.id, outcome: null },
            data: lapsed ? { outcome: lapsed.outcome, outcomeAt: lapsed.at } : { outcome: 'review', outcomeAt: now },
          });
        }
      });
    }
  }

  /**
   * 만난 다음 날 참석 묻기 — 약속 시각이 지나고 한국 날짜로 1~2일째, 한국 시각 10시 이후 회차에 두 사람 각자에게 한 번.
   * 상대 이름은 넣지 않는다. 대화가 약속 뒤에 끝났으면 묻는다. 한 회차에 한 사람에게 한 통 (약속과 만남 설계 5장)
   */
  async askAttendance(now: Date): Promise<void> {
    const due = await this.prisma.appointment.findMany({
      where: { status: 'confirmed', when: { lt: now, gte: new Date(now.getTime() - 3 * 24 * HOUR_MS) } },
      orderBy: { when: 'asc' },
    });
    const asked = new Set<string>();
    for (const appt of due) {
      const day = attendanceAskDay(appt.when, now);
      if (!day) continue;
      const intro = await this.prisma.introduction.findUnique({ where: { id: appt.introductionId } });
      const endedAt = intro?.endedAt ?? (intro && intro.status !== 'connected' ? intro.closedAt : null);
      if (!intro || (endedAt && endedAt <= appt.when)) continue;
      const sides = await this.prisma.appointmentSide.findMany({ where: { appointmentId: appt.id, askedAt: null } });
      for (const side of sides) {
        if (asked.has(side.userId)) continue;
        // 한 사람이 실패해도 다른 사람 묻기와 이 회차의 짝 찾기는 이어 간다 — 묻지 못한 사람은 다음 회차에 (리뷰 12-21)
        try {
          const user = await this.prisma.user.findUnique({ where: { id: side.userId }, select: { status: true } });
          if (user?.status !== 'active') continue;
          const line = await this.prisma.$transaction(async (tx) => {
            const { count } = await tx.appointmentSide.updateMany({ where: { appointmentId: appt.id, userId: side.userId, askedAt: null }, data: { askedAt: now } });
            if (count === 0) return null;
            // 갈피가 먼저 건 말로 둔다 — 답할 때까지 갈피가 연 대화라 늦게 글로 답해도 하루 턴으로 세지 않는다(설계 4-11·11장).
            // 하루 먼저 말 걸기 자리는 쓰지 않는다
            await tx.galpiState.updateMany({ where: { userId: side.userId }, data: { threadOpener: 'galpi', threadAt: now, unansweredProactive: { increment: 1 } } });
            return saveGalpiLine(tx, side.userId, {
              content: day === 1 ? MEETING_COPY.askYesterday : MEETING_COPY.askDayBefore,
              quickReply: { type: 'meeting_attendance', appointmentId: appt.id, until: attendanceAnswerUntil(appt.when).toISOString() },
            }, await orderedAt(tx, side.userId, now));
          });
          if (!line) continue;
          asked.add(side.userId);
          await this.notifier.notify(side.userId, line, 'meeting-ask');
        } catch (error) {
          this.logger.warn(`meeting ask failed user=${side.userId} error=${describeError(error)}`);
        }
      }
    }
  }

  async remind(now: Date): Promise<void> {
    const open = await this.prisma.introduction.findMany({ where: { status: 'open', expiresAt: { lte: new Date(now.getTime() + 24 * HOUR_MS) } } });
    for (const intro of open) {
      const sides = await this.prisma.introductionSide.findMany({ where: { introductionId: intro.id, answer: null } });
      const hoursLeft = (intro.expiresAt.getTime() - now.getTime()) / HOUR_MS;
      for (const side of sides) {
        const due = REMINDERS.find((h) => hoursLeft <= h && !side.reminded.includes(h));
        if (due === undefined || side.reminded.some((h) => h <= due)) continue;
        // 늦게 돌아 24·12 를 한꺼번에 지났으면 12 만 보내고 둘 다 보낸 것으로 둔다
        const passed = REMINDERS.filter((h) => hoursLeft <= h);
        const line = await this.prisma.$transaction(async (tx) => {
          await tx.introductionSide.update({ where: { id: side.id }, data: { reminded: [...new Set([...side.reminded, ...passed])] } });
          return appendGalpiLine(tx, side.userId, due === 12 ? GALPI_COPY.letter.reminder12 : GALPI_COPY.letter.reminder24, now);
        });
        await this.notifier.notify(side.userId, line, 'letter-reminder');
      }
    }
  }

  async match(at: Date): Promise<number> {
    // 분 단위로 맞춘다 — 보낸 시각이 기한·알림의 기준이라, 다음 회차가 몇 ms 이르게 돌아도 한 시간 밀리지 않게
    const now = new Date(Math.floor(at.getTime() / 60_000) * 60_000);
    const ready = await this.eligible(now);
    const conducts = await loadConduct(this.prisma, ready.map((m) => m.id));
    // 노쇼로 멈춘 사람은 받지도, 후보가 되지도 않는다 (무시·노쇼·기다림 설계 5.1)
    const members = ready.filter((m) => !noShowPaused(conducts.get(m.id)!.cases, now));
    if (members.length < 2) return 0;
    const histories = new Map(members.map((m) => [m.id, historyOf(conducts.get(m.id)!, now)]));
    for (const m of members) {
      const conduct = conducts.get(m.id)!;
      m.lastLetterAt = histories.get(m.id)!.lastLetterAt;
      m.longWaitSince = longWaitSince(conduct.facts, conduct.wait);
    }
    const slowed = (m: Candidate) => slowedNow(slowRanges(conducts.get(m.id)!.facts, conducts.get(m.id)!.safety, m.id), now) !== null;
    const receivers = members.filter((m) => canReceive(m, histories.get(m.id)!, slowed(m) ? now : undefined));
    const lastJudged = await this.lastJudgedToday(receivers.map((m) => m.id), now);
    const taken = new Set<string>();
    let sent = 0;
    for (const self of queueOrder(receivers) as Candidate[]) {
      if (taken.has(self.id)) continue;
      const fits = queueOrder(receivers.filter((c) => !taken.has(c.id) && mutualFit(self, c, histories.get(self.id)!) && mutualFit(c, self, histories.get(c.id)!))) as Candidate[];
      if (!fits.length) continue;
      const judged = lastJudged.get(self.id);
      // 다시 묻는 것은 새 후보가 왔거나, 그 뒤 오래 기다린 사람이 됐을 때만
      if (judged && !fits.some((c) => c.readyAt > judged) && !(self.longWaitSince && self.longWaitSince > judged)) continue;
      // 다시 판단하는 까닭은 새 후보 — 새로 온 사람을 앞에 두어야 다섯 명 안에 들어간다
      const ordered = judged ? [...fits.filter((c) => c.readyAt > judged), ...fits.filter((c) => c.readyAt <= judged)] : fits;
      try {
        const partnerId = await this.judgeAndSend(self, ordered.slice(0, POLICY.introduction.llmCandidateLimit), now);
        if (partnerId) {
          taken.add(self.id);
          taken.add(partnerId);
          sent += 1;
        }
      } catch (error) {
        this.logger.warn(`match failed user=${self.id} error=${describeError(error)}`);
      }
    }
    return sent;
  }

  /** 받을 준비가 된 사람 — 활동·본인인증·소개 쉬기 아님·만날 지역·알게 됨·준비 끝 말·대표 사진 */
  private async eligible(now: Date): Promise<Candidate[]> {
    const users = await this.prisma.user.findMany({
      where: { status: 'active', introductionsPaused: false },
      select: {
        id: true, gender: true, targetGender: true, birthYear: true, targetAgeMin: true, targetAgeMax: true, meetingAreas: true, membershipType: true,
        auth: { select: { identityVerified: true } },
        profile: { select: { displayName: true } },
        consents: { where: { consentType: 'sensitive_info' }, orderBy: { agreedAt: 'desc' }, take: 1, select: { consentType: true, agreed: true } },
      },
    });
    // AI 동의(민감정보 별도 동의)를 거둔 사람의 서고는 갈피에게 보내지 않는다 — 갈피 대화·먼저 말 걸기와 같은 기준 (CLAUDE.md 10.2b)
    const consented = (u: (typeof users)[number]) => u.consents[0]?.agreed === true;
    const usable = users.filter((u) => consented(u) && u.auth?.identityVerified && u.meetingAreas.length > 0 && u.gender !== 'other' && u.targetGender !== 'other');
    const ids = usable.map((u) => u.id);
    const [states, readyLines, photos] = await Promise.all([
      this.prisma.galpiState.findMany({ where: { userId: { in: ids }, knownAt: { not: null } } }),
      this.prisma.galpiMessage.findMany({ where: { userId: { in: ids }, sender: 'galpi', quickReply: { path: ['type'], equals: 'intro_ready' } }, orderBy: { createdAt: 'asc' } }),
      this.prisma.photo.findMany({ where: { userId: { in: ids }, isMain: true, deletedAt: null, reviewStatus: { not: 'rejected' } } }),
    ]);
    const known = new Set(states.map((s) => s.userId));
    const readyAt = new Map<string, Date>();
    for (const line of readyLines) if (!readyAt.has(line.userId)) readyAt.set(line.userId, line.createdAt);
    const withPhoto = new Set(photos.map((p) => p.userId));
    return usable
      .filter((u) => known.has(u.id) && readyAt.has(u.id) && withPhoto.has(u.id))
      .map((u) => ({
        id: u.id,
        gender: u.gender as 'male' | 'female',
        targetGender: u.targetGender as 'male' | 'female',
        age: ageAt(u.birthYear, now),
        targetAgeMin: u.targetAgeMin,
        targetAgeMax: u.targetAgeMax,
        meetingAreas: u.meetingAreas,
        plan: u.membershipType === 'free' ? 'free' : 'member',
        readyAt: readyAt.get(u.id)!,
        lastLetterAt: null,
        longWaitSince: null,
        displayName: u.profile?.displayName ?? null,
        religionAllowed: u.consents.find((c) => c.consentType === 'sensitive_info')?.agreed === true,
      }));
  }

  /** 오늘(한국) 보내지 않음으로 판단받은 마지막 시각 */
  private async lastJudgedToday(ids: string[], now: Date): Promise<Map<string, Date>> {
    const rows = await this.prisma.matchJudgement.findMany({ where: { userId: { in: ids }, judgedAt: { gte: kstDayStart(now) }, result: 'none' } });
    const map = new Map<string, Date>();
    for (const r of rows) if (!map.has(r.userId) || r.judgedAt > map.get(r.userId)!) map.set(r.userId, r.judgedAt);
    return map;
  }

  /** 갈피에게 묻고, 고르면 편지를 만든다. 고른 상대 ID */
  private async judgeAndSend(self: Candidate, candidates: Candidate[], now: Date): Promise<string | null> {
    const people = await Promise.all([self, ...candidates].map((p, i) => this.matchPerson(p, i === 0 ? '기준' : `후보${i}`)));
    const pick = await judgeMatch(this.llm, self.id, people[0], people.slice(1));
    // 실패는 판단이 아니다 — 남기지 않아야 다음 회차에 다시 묻는다
    if (pick === 'failed') return null;
    if (pick === 'none') {
      await this.prisma.matchJudgement.create({ data: { userId: self.id, judgedAt: now, result: 'none' } });
      return null;
    }
    const partner = candidates[people.findIndex((p) => p.alias === pick.alias) - 1];
    const lines = await this.prisma.$transaction(async (tx) => {
      // 갈피가 판단하는 사이(몇 초) 차단하거나 소개를 쉬었거나 노쇼로 멈췄으면 보내지 않는다
      const still = await tx.user.findMany({ where: { id: { in: [self.id, partner.id] }, status: 'active', introductionsPaused: false } });
      const blocked = (await tx.block.findFirst({ where: { blockerId: self.id, blockedId: partner.id } }))
        ?? (await tx.block.findFirst({ where: { blockerId: partner.id, blockedId: self.id } }));
      const paused = noShowPaused(await tx.noShowCase.findMany({ where: { userId: { in: [self.id, partner.id] } } }), now);
      if (still.length !== 2 || blocked || paused) return null;
      const [userAId, userBId] = [self.id, partner.id].sort();
      const intro = await tx.introduction.create({
        data: { userAId, userBId, sentAt: now, expiresAt: new Date(now.getTime() + POLICY.introduction.letterExpiryHours * HOUR_MS) },
      });
      await this.createSide(tx, intro.id, self.id, pick.forSelf);
      await this.createSide(tx, intro.id, partner.id, pick.forCandidate);
      await tx.matchJudgement.create({ data: { userId: self.id, judgedAt: now, result: 'sent', introductionId: intro.id } });
      const arrived: GalpiMessage[] = [];
      for (const userId of [self.id, partner.id]) {
        const line = await appendGalpiLine(tx, userId, GALPI_COPY.letter.arrived, now);
        await tx.galpiMessage.create({ data: { userId, sender: 'galpi', kind: 'letter', content: '', introductionId: intro.id, createdAt: new Date(line.createdAt.getTime() + 1) } });
        arrived.push(line);
      }
      return arrived;
    });
    if (!lines) return null;
    await Promise.all(lines.map((line) => this.notifier.notify(line.userId, line, 'letter')));
    return partner.id;
  }

  private async createSide(tx: Tx, introductionId: string, userId: string, text: SideText): Promise<void> {
    await tx.introductionSide.create({
      data: {
        introductionId,
        userId,
        why: text.why,
        offPreference: text.offPreference,
        groundClaimIds: text.groundClaimIds,
        stories: text.stories.map((s, i) => ({ id: `s${i + 1}`, text: s, state: 'suggested' })),
      },
    });
  }

  /** LLM 에 넘기는 한 사람 — 이름은 [이름] 으로, 연락처는 지운다. 조건 정보는 넣지 않는다 */
  private async matchPerson(p: Candidate, alias: string): Promise<MatchPerson> {
    const snapshot = await this.wiki.snapshot(p.id);
    const clean = (text: string) => pseudonymize(text, { name: p.displayName ?? undefined });
    // story 는 본인에게 이야기로 제안할 원문(연락처만 지움) — 갈피에게는 가명 문장(text)만 간다
    const claims = MATCH_PAGES.flatMap((page) =>
      snapshot.pages[page].slice(-MAX_CLAIMS_PER_PAGE).map((c) => ({ id: c.id, page, text: clean(c.text), story: redactContacts(c.text) })));
    const practicalFacts = Object.fromEntries(
      Object.entries(snapshot.facts).filter(([key]) => (PROFILE_ITEMS as Record<string, { kind: string }>)[key]?.kind === 'practical' && key !== 'area'),
    );
    const religionCode = p.religionAllowed ? snapshot.facts['religion' satisfies ProfileItemKey]?.value : null;
    return {
      alias,
      age: p.age,
      area: p.meetingAreas.join('·'),
      claims,
      practical: profileLines(practicalFacts).map(clean),
      ...(p.longWaitSince ? { longWait: true } : {}),
      religion: religionCode ? (decodeChoice('religion', religionCode) ?? null) : null,
    };
  }
}
