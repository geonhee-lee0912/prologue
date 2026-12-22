import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { GalpiMessage, IntroductionWait, NoShowCase, Prisma } from '@prisma/client';
import { ErrorCode, GALPI_COPY, type IntroductionStandingDto, type NoShowNoticeDto, POLICY, scrubForStorage } from '@prologue/shared';
import { describeError } from '../common/describe-error';
import { AppException } from '../common/exceptions/app.exception';
import { type GalpiLine, orderedAt, saveGalpiLine } from '../galpi/messages';
import { GalpiNotifier } from '../galpi/notifier';
import { PrismaService } from '../prisma/prisma.service';
import { type Conduct, historyOf, loadConduct, loadNoShowStories, slowedOf } from './conduct-facts';
import { caseStage, effectiveDays, hasOpenLetter, kstDayKey, lastReceivedAt, noShowTrigger, type NoShowStory, noticeHour, passStreak, slowedNow, slowRanges } from './conduct-rules';
import { purgeMeetingRecords } from './retention';
import { canReceive, kstDayStart, type Member } from './rules';

const HOUR_MS = 3_600_000;
/** 지우기는 하루 한 번, 사람이 적은 새벽 회차에 */
const PURGE_KST_HOUR = 4;

type Tx = Prisma.TransactionClient;
type WaitData = Partial<Omit<IntroductionWait, 'userId'>>;

/** 지금 보여 줄 안내 하나 — 진행 중인 것이 먼저, 없으면 받아들여진 결과 */
function noShowNotice(cases: NoShowCase[], now: Date): NoShowNoticeDto | null {
  const stages = [...cases].sort((a, b) => b.noticedAt.getTime() - a.noticedAt.getTime()).flatMap((c) => caseStage(c, now) ?? []);
  return stages.find((s) => s.stage !== 'accepted') ?? stages[0] ?? null;
}

const noShowActive = (cases: NoShowCase[], now: Date): boolean => {
  const notice = noShowNotice(cases, now);
  return notice !== null && notice.stage !== 'accepted';
};

/**
 * 무시·노쇼·기다림 — 매시 회차의 새 단계와 본인에게 보이는 상태 (무시·노쇼·기다림 설계 4.3·5·6장).
 * 하루에 하나: 노쇼 안내 → 편지가 준다는 말 → 다듬기 → 기다림. 소명 결과는 따로 놓는다
 */
@Injectable()
export class ConductService {
  private readonly logger = new Logger(ConductService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: GalpiNotifier,
  ) {}

  /** members — 소개가 열려 있을 때 받을 준비가 된 사람. 닫혀 있으면 비어 있고, 그날은 기다린 날로 세지 않는다 */
  async runHourly(at: Date, members: Member[]): Promise<void> {
    // 짝 찾기와 같은 분 단위 — 표시가 붙은 때와 판단한 때를 견준다
    const now = new Date(Math.floor(at.getTime() / 60_000) * 60_000);
    const hour = Math.floor((now.getTime() - kstDayStart(now).getTime()) / HOUR_MS);
    if (hour === PURGE_KST_HOUR) await this.purge(now);
    if (hour < POLICY.conduct.noticeFromKstHour) return;
    const stories = await loadNoShowStories(this.prisma);
    const states = await this.prisma.galpiState.findMany({ where: { knownAt: { not: null } } });
    const users = await this.prisma.user.findMany({ where: { id: { in: states.map((s) => s.userId) }, status: 'active' }, select: { id: true } });
    const conducts = await loadConduct(this.prisma, users.map((u) => u.id));
    const memberById = new Map(members.map((m) => [m.id, m]));
    for (const { id } of users) {
      // 한 사람이 실패해도 다른 사람과 이 회차의 짝 찾기는 이어 간다 — 놓지 못한 말은 다음 회차에
      try {
        await this.runFor(id, conducts.get(id)!, stories.get(id) ?? [], memberById.get(id), now);
      } catch (error) {
        this.logger.warn(`conduct failed user=${id} error=${describeError(error)}`);
      }
    }
  }

  private async purge(now: Date): Promise<void> {
    try {
      await purgeMeetingRecords(this.prisma, now, (id, error) => this.logger.warn(`meeting record purge failed user=${id} error=${describeError(error)}`));
    } catch (error) {
      this.logger.warn(`meeting record purge failed error=${describeError(error)}`);
    }
  }

  private async runFor(userId: string, conduct: Conduct, stories: NoShowStory[], member: Member | undefined, now: Date): Promise<void> {
    const wait = member ? await this.countDay(member, conduct, now) : conduct.wait;
    if (!noticeHour(now)) return;
    await this.placeResults(userId, conduct.cases, now);
    if (wait?.lastNoticeOn === kstDayKey(now)) return;

    const active = noShowActive(conduct.cases, now);
    const used = new Set(conduct.cases.flatMap((c) => c.appointmentIds));
    const trigger = active ? null : noShowTrigger(stories, used, conduct.safety, conduct.myBlocks, now);
    if (trigger) {
      const line = await this.place(userId, { content: GALPI_COPY.conduct.noShowNotice }, now, {}, async (tx) => {
        await tx.noShowCase.create({ data: { userId, appointmentIds: trigger.appointmentIds, triggeredAt: trigger.at, noticedAt: now } });
      });
      if (line) await this.notifier.notify(userId, line, 'no-show-notice');
      return;
    }

    if (await this.recentSafety(userId, now)) return;
    const slowed = slowedOf(conduct, userId, now);
    // 잠금 화면에 남이 볼 수 있어 알림은 보내지 않는다 — 다듬기도 같다
    if (slowed && !(wait?.slowNotedFrom && wait.slowNotedFrom >= slowed.from)) {
      await this.place(userId, { content: GALPI_COPY.conduct.slowed }, now, { slowNotedFrom: slowed.from });
      return;
    }
    if (!member || active) return;

    const { passStreakForHelp } = POLICY.waiting;
    const streak = passStreak(conduct.facts);
    const streakStart = streak.at(-1)?.sentAt;
    if (streakStart && streak.length >= passStreakForHelp && !(wait?.passHelpAt && wait.passHelpAt > streakStart)) {
      await this.place(userId, { content: GALPI_COPY.conduct.passHelp, quickReply: { type: 'pass_help' } }, now, { passHelpAt: now });
    }
  }

  /** 기다림 카드 — 그 회차의 짝 찾기가 끝난 뒤, 아직 답할 편지가 없는 사람에게만 (6.2) */
  async noteWaiting(at: Date, members: Member[]): Promise<void> {
    const now = new Date(Math.floor(at.getTime() / 60_000) * 60_000);
    if (!noticeHour(now)) return;
    const conducts = await loadConduct(this.prisma, members.map((m) => m.id));
    for (const { id } of members) {
      try {
        await this.noteWaitingFor(id, conducts.get(id)!, now);
      } catch (error) {
        this.logger.warn(`waiting note failed user=${id} error=${describeError(error)}`);
      }
    }
  }

  private async noteWaitingFor(userId: string, { facts, wait, cases }: Conduct, now: Date): Promise<void> {
    if (!wait || wait.lastNoticeOn === kstDayKey(now) || hasOpenLetter(facts) || noShowActive(cases, now)) return;
    const { noLetterDays } = POLICY.waiting;
    const days = effectiveDays(facts, wait);
    if (Math.floor(days / noLetterDays) <= Math.floor(wait.noteDays / noLetterDays) || (await this.recentSafety(userId, now))) return;
    const line = await this.place(userId, { content: GALPI_COPY.conduct.waiting, quickReply: { type: 'waiting_note' } }, now, { noteDays: days, notedAt: now });
    if (line) await this.notifier.notify(userId, line, 'waiting-note');
  }

  /** 편지를 받을 수 있던 날 하루 — 답할 편지·기다리는 편지·찬 상한·노쇼 멈춤이면 세지 않는다 (6.2) */
  private async countDay(member: Member, conduct: Conduct, now: Date): Promise<IntroductionWait | null> {
    const { wait, facts } = conduct;
    const today = kstDayKey(now);
    if (wait?.countedOn === today || hasOpenLetter(facts) || noShowNotice(conduct.cases, now)?.stage === 'paused') return wait;
    const history = historyOf(conduct, now);
    const slowed = slowedOf(conduct, member.id, now);
    if (!canReceive({ ...member, lastLetterAt: history.lastLetterAt }, history, slowed ? now : undefined)) return wait;
    const before = effectiveDays(facts, wait);
    const days = before + 1;
    const { noLetterDays } = POLICY.waiting;
    const longSince = days < noLetterDays ? null : before >= noLetterDays ? (wait?.longSince ?? now) : now;
    const data = { days, countedOn: today, sinceAt: lastReceivedAt(facts), longSince, ...(before === 0 ? { noteDays: 0 } : {}) };
    if (!wait) return this.prisma.introductionWait.create({ data: { userId: member.id, ...data } });
    // 겹친 회차 — 먼저 센 쪽만
    await this.prisma.introductionWait.updateMany({ where: { userId: member.id, countedOn: wait.countedOn }, data });
    return this.prisma.introductionWait.findUnique({ where: { userId: member.id } });
  }

  private async recentSafety(userId: string, now: Date): Promise<boolean> {
    const since = new Date(now.getTime() - POLICY.galpi.quietAfterSafetyHours * HOUR_MS);
    return (await this.prisma.galpiMessage.findFirst({ where: { userId, safety: true, createdAt: { gte: since } } })) !== null;
  }

  /** 사람이 읽은 결과 — 그날의 다른 말과 상관없이 한 번 (5.1) */
  private async placeResults(userId: string, cases: NoShowCase[], now: Date): Promise<void> {
    for (const c of cases) {
      if (!c.decidedAt || c.resultNotedAt) continue;
      const line = await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.noShowCase.updateMany({ where: { id: c.id, resultNotedAt: null }, data: { resultNotedAt: now } });
        return count ? this.say(tx, userId, { content: GALPI_COPY.conduct.appealResult }, now) : null;
      });
      if (line) await this.notifier.notify(userId, line, 'no-show-result');
    }
  }

  /** 그날의 말 하나 — 겹친 회차에도 하나만. 이미 놓은 날이면 null */
  private async place(userId: string, line: GalpiLine, now: Date, data: WaitData, also?: (tx: Tx) => Promise<void>): Promise<GalpiMessage | null> {
    const today = kstDayKey(now);
    return this.prisma.$transaction(async (tx) => {
      // 상태 행을 잠근 뒤 다시 본다
      await tx.galpiState.updateMany({ where: { userId }, data: { userId } });
      const fresh = await tx.introductionWait.findUnique({ where: { userId } });
      if (fresh?.lastNoticeOn === today) return null;
      if (fresh) await tx.introductionWait.update({ where: { userId }, data: { ...data, lastNoticeOn: today } });
      else await tx.introductionWait.create({ data: { userId, ...data, lastNoticeOn: today } });
      await also?.(tx);
      return this.say(tx, userId, line, now);
    });
  }

  /** 갈피가 먼저 건 말로 둔다 — 이어 답해도 갈피가 연 대화다 */
  private async say(tx: Tx, userId: string, line: GalpiLine, now: Date): Promise<GalpiMessage> {
    await tx.galpiState.updateMany({ where: { userId }, data: { threadOpener: 'galpi', threadAt: now } });
    return saveGalpiLine(tx, userId, line, await orderedAt(tx, userId, now));
  }

  /** 사정 보내기 — 3일 안에 한 번. 두 번 눌러도 처음 것이 남고, 겹치면 서버가 받은 시각으로 가른다 (5.1·9.2) */
  async appeal(userId: string, text: string, now: Date): Promise<void> {
    const cases = await this.prisma.noShowCase.findMany({ where: { userId } });
    const current = cases.find((c) => ['notice', 'reviewing'].includes(caseStage(c, now)?.stage ?? ''));
    if (current?.appealAt) return;
    const opened = new Date(now.getTime() - POLICY.conduct.noShowAppealDays * 24 * HOUR_MS);
    const sent = current
      ? await this.prisma.noShowCase.updateMany({ where: { id: current.id, appealAt: null, noticedAt: { gt: opened } }, data: { appealText: scrubForStorage(text).text, appealAt: now } })
      : { count: 0 };
    if (sent.count) return;
    const fresh = current && (await this.prisma.noShowCase.findUnique({ where: { id: current.id } }));
    if (!fresh?.appealAt) throw new AppException(ErrorCode.LETTER_CLOSED, '사정을 보낼 수 있는 때가 지났어요.', HttpStatus.CONFLICT);
  }

  /** 앱이 받는 내 소개 상태 — 이유·때·횟수·알린 사람·메모는 없다 (9.3, AGENTS.md 10.2) */
  async standing(userId: string, now = new Date()): Promise<IntroductionStandingDto> {
    const [user, conducts] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { leadWithStory: true } }),
      loadConduct(this.prisma, [userId]),
    ]);
    const conduct = conducts.get(userId)!;
    // 갈피가 말한 기간만 보인다 — 월요일 새벽에 먼저 뜨지 않고, 이어서 다시 줄면 새 말을 놓기 전까지 앞 기간을 보인다
    const noted = conduct.wait?.slowNotedFrom;
    const told = noted ? slowedNow(slowRanges(conduct.facts, conduct.safety, userId, noted).filter((r) => r.from <= noted), now) : null;
    return { slowedUntil: told?.until.toISOString() ?? null, noShow: noShowNotice(conduct.cases, now), leadWithStory: user?.leadWithStory ?? false };
  }
}
