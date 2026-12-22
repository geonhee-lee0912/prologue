import { type NoShowNoticeDto, POLICY } from '@prologue/shared';
import { kstDayStart, kstWeekStart } from './rules';

/**
 * 무시·노쇼·기다림 판정 — 판단 없는 순수 함수 (무시·노쇼·기다림 설계 4·5·6장).
 * 이미 남아 있는 편지·대화방·참석 답에서 매번 계산한다. DB 를 읽는 것은 conduct-facts.ts 가 한다
 */

const HOUR_MS = 60 * 60 * 1000;
const DAY_MS = 24 * HOUR_MS;

export interface Answer {
  sharedAt: Date | null;
  answer: string | null;
  answeredAt: Date | null;
}

/** 한 사람이 본 편지 한 통 */
export interface LetterFact {
  partnerId: string;
  status: string;
  closedReason: string | null;
  sentAt: Date;
  expiresAt: Date;
  closedAt: Date | null;
  firstMessageBy: string | null;
  outcome: string | null;
  outcomeAt: Date | null;
  endedAt: Date | null;
  endReason: string | null;
  endedBy: string | null;
  /** 상대가 탈퇴·정지된 때 — 그 뒤로는 답할 수 없었다. 정지는 때가 남지 않아 늘 먼저로 본다. 지금 있는 사람이면 null */
  partnerGoneAt: Date | null;
  mine: Answer;
  theirs: Answer;
}

export interface SafetyMark {
  partnerId: string;
  at: Date;
}

export interface SafetyMarks {
  /** 내가 한 신고 — 받아들여지지 않은 것은 뺀다 */
  reports: SafetyMark[];
  /** 어느 쪽이 했든 */
  blocks: SafetyMark[];
}

const plus = (at: Date, ms: number) => new Date(at.getTime() + ms);
const latest = (dates: Date[]): Date | null => (dates.length ? new Date(Math.max(...dates.map((d) => d.getTime()))) : null);

/** 다음 월요일 한국 자정 — 월요일이면 그다음 주 */
export function nextKstMonday(at: Date): Date {
  return plus(kstWeekStart(at), 7 * DAY_MS);
}

/** 그 일을 알릴 수 있는 때 — 다음 월요일 10시. 방금 끝난 일과 이어 짐작하지 못하게 */
function noticeAt(at: Date): Date {
  return plus(nextKstMonday(at), POLICY.conduct.noticeFromKstHour * HOUR_MS);
}

/** 갈피가 먼저 말을 놓는 시간 — 10시부터 조용한 시간 전까지 */
export function noticeHour(now: Date): boolean {
  const hour = Math.floor((now.getTime() - kstDayStart(now).getTime()) / HOUR_MS);
  return hour >= POLICY.conduct.noticeFromKstHour && hour < POLICY.galpi.quietHours.startHour;
}

/** 한국 날짜 YYYY-MM-DD */
export function kstDayKey(now: Date): string {
  return plus(kstDayStart(now), 9 * HOUR_MS).toISOString().slice(0, 10);
}

/** 내가 답하지 않고 지나간 때 — 아니면 null (4.1) */
export function ignoredAt(f: LetterFact, me: string): Date | null {
  const at = silentAt(f, me);
  return at && !(f.partnerGoneAt && f.partnerGoneAt < at) ? at : null;
}

function silentAt(f: LetterFact, me: string): Date | null {
  if (f.status === 'expired' && f.closedReason === 'expired') {
    const inTime = f.theirs.answeredAt !== null && f.theirs.answeredAt.getTime() <= f.expiresAt.getTime() - POLICY.conduct.ignoreMinDecideHours * HOUR_MS;
    return f.mine.sharedAt && f.theirs.sharedAt && f.theirs.answer === 'accept' && f.mine.answer === null && inTime ? f.expiresAt : null;
  }
  // 답 없이 지나간 뒤 차단·탈퇴로 끊겨도 지난 일은 남는다 — 차단으로 벗어나지 못한다 (4.1)
  if (f.status !== 'connected' && f.closedReason !== 'cutoff') return null;
  if (f.outcome === 'noGreeting') return f.outcomeAt;
  if (f.outcome === 'noReply') return f.firstMessageBy === me ? null : f.outcomeAt;
  return f.endReason === 'faded' && f.endedBy !== me ? f.endedAt : null;
}

export interface SlowRange {
  from: Date;
  until: Date;
}

/**
 * 편지가 주는 기간들 — 90일 안에 두 번이면 뒤의 것 다음 월요일부터 30일 (4.2).
 * notedFrom — 갈피가 이미 말한 가장 최근 기간의 시작. 다른 말에 밀려 아직 말하지 못한 기간이면 그때까지 한 신고를 모두 인정한다
 */
export function slowRanges(facts: LetterFact[], safety: SafetyMarks, me: string, notedFrom: Date | null): SlowRange[] {
  const ignored = facts
    .flatMap((f) => {
      const at = ignoredAt(f, me);
      return at && !safety.blocks.some((b) => b.partnerId === f.partnerId && b.at < at) ? [{ partnerId: f.partnerId, at }] : [];
    })
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const { ignoreWindowDays, ignoreRepeatCount, ignorePenaltyDays } = POLICY.conduct;
  return ignored.flatMap((last, i) => {
    const from = nextKstMonday(last.at);
    const told = notedFrom !== null && notedFrom >= from;
    // 알리기 전에 신고한 상대와의 일은 두 번 어느 쪽으로도 세지 않는다
    const counts = (x: { partnerId: string }) => !safety.reports.some((r) => r.partnerId === x.partnerId && (!told || r.at < noticeAt(last.at)));
    if (!counts(last)) return [];
    const within = ignored.slice(0, i + 1).filter((x) => counts(x) && last.at.getTime() - x.at.getTime() <= ignoreWindowDays * DAY_MS);
    if (within.length < ignoreRepeatCount) return [];
    return [{ from, until: plus(from, ignorePenaltyDays * DAY_MS) }];
  });
}

/** 지금 걸린 기간 중 가장 늦게 끝나는 것 */
export function slowedNow(ranges: SlowRange[], now: Date): SlowRange | null {
  return ranges.filter((r) => r.from <= now && now < r.until).sort((a, b) => b.until.getTime() - a.until.getTime())[0] ?? null;
}

/** 상대가 할 일을 하지 않아 닫힌 편지 — 받은 것으로 치지 않는다 (6.1) */
export function undelivered(f: Pick<LetterFact, 'status' | 'closedReason' | 'mine' | 'theirs'>): boolean {
  if (f.status !== 'expired' || f.closedReason !== 'expired') return false;
  return (f.mine.sharedAt !== null && f.theirs.sharedAt === null) || (f.mine.answer === 'accept' && f.theirs.answer === null);
}

export function hasOpenLetter(facts: LetterFact[]): boolean {
  return facts.some((f) => f.status === 'open');
}

/** 받은 것으로 친 마지막 편지를 보낸 때 — 열린 편지는 아직 모른다 */
export function lastReceivedAt(facts: LetterFact[]): Date | null {
  return latest(facts.filter((f) => f.status !== 'open' && !undelivered(f)).map((f) => f.sentAt));
}

/** 연속으로 넘겨진 편지, 최근 것부터 — 상대가 공개를 허락한 편지에서 끊긴다 (6.3) */
export function passStreak(facts: LetterFact[]): LetterFact[] {
  const streak: LetterFact[] = [];
  for (const f of [...facts].sort((a, b) => b.sentAt.getTime() - a.sentAt.getTime())) {
    if (f.theirs.answer === 'pass') streak.push(f);
    else if (f.theirs.sharedAt || f.theirs.answer) break;
  }
  return streak;
}

export interface WaitCount {
  days: number;
  sinceAt: Date | null;
  longSince: Date | null;
}

/** 지금까지 기다린 날 — 그 뒤 편지를 받았으면 0 */
export function effectiveDays(facts: LetterFact[], wait: WaitCount | null): number {
  if (!wait) return 0;
  const received = lastReceivedAt(facts);
  return received && (!wait.sinceAt || received > wait.sinceAt) ? 0 : wait.days;
}

/** 오래 기다린 사람이 된 때 — 아니면 null (6.3) */
export function longWaitSince(facts: LetterFact[], wait: WaitCount | null): Date | null {
  const { noLetterDays, passStreakForWiden } = POLICY.waiting;
  const streak = passStreak(facts);
  const since = [
    wait && effectiveDays(facts, wait) >= noLetterDays ? wait.longSince : null,
    streak.length >= passStreakForWiden ? streak[streak.length - passStreakForWiden].theirs.answeredAt : null,
  ].filter((d): d is Date => d !== null);
  return since.length ? new Date(Math.min(...since.map((d) => d.getTime()))) : null;
}

/** 편지와 대화에서 마지막으로 힘들었던 때 (7장) */
export function lastHardMoment(facts: LetterFact[], me: string): Date | null {
  return latest(
    facts
      .flatMap((f) => [
        f.theirs.answer === 'pass' ? f.theirs.answeredAt : null,
        undelivered(f) ? f.closedAt : null,
        f.outcome === 'noReply' && f.firstMessageBy === me ? f.outcomeAt : null,
        f.endReason === 'faded' && f.endedBy === me ? f.endedAt : null,
      ])
      .filter((d): d is Date => d !== null),
  );
}

/** 상대가 "나오지 않았어요"라고 답한 약속 하나 */
export interface NoShowStory {
  appointmentId: string;
  partnerId: string;
  /** 만나기로 한 때 */
  when: Date;
  /** 답한 때 */
  at: Date;
}

/** 안내할 때가 된 노쇼 — 서로 다른 두 사람, 180일 안, 다음 월요일 10시 뒤 (5.1) */
export function noShowTrigger(stories: NoShowStory[], used: Set<string>, safety: SafetyMarks, myBlocks: SafetyMark[], now: Date): { at: Date; appointmentIds: string[] } | null {
  const counted = stories
    .filter((s) => !used.has(s.appointmentId))
    .filter((s) => !safety.reports.some((r) => r.partnerId === s.partnerId) && !myBlocks.some((b) => b.partnerId === s.partnerId && b.at < s.when))
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  const { noShowWindowDays, noShowDistinctPartners } = POLICY.conduct;
  const since = (last: NoShowStory) => counted.filter((s) => last.at.getTime() - s.at.getTime() <= noShowWindowDays * DAY_MS);
  const last = counted.find((x) => new Set(since(x).filter((s) => s.at <= x.at).map((s) => s.partnerId)).size >= noShowDistinctPartners);
  if (!last || now < noticeAt(last.at)) return null;
  return { at: last.at, appointmentIds: since(last).map((s) => s.appointmentId) };
}

/** 안내의 지금 단계 — 끝났으면 null. 근거와 횟수는 담지 않는다 (5.1, AGENTS.md 10.2) */
export function caseStage(c: { noticedAt: Date; appealAt: Date | null; decision: string | null; decidedAt: Date | null }, now: Date): NoShowNoticeDto | null {
  const { noShowAppealDays, noShowPauseDays, noShowResultVisibleDays } = POLICY.conduct;
  if (c.decision === 'accepted') return c.decidedAt && now < plus(c.decidedAt, noShowResultVisibleDays * DAY_MS) ? { stage: 'accepted' } : null;
  if (c.appealAt && !c.decision) return { stage: 'reviewing' };
  const appealEnd = plus(c.noticedAt, noShowAppealDays * DAY_MS);
  const from = c.decidedAt && c.decidedAt > appealEnd ? c.decidedAt : appealEnd;
  const until = plus(from, noShowPauseDays * DAY_MS);
  const rejected = c.decision === 'rejected' ? ({ appealRejected: true } as const) : {};
  if (now < from) return { stage: 'notice', pauseFrom: from.toISOString(), ...rejected };
  return now < until ? { stage: 'paused', until: until.toISOString(), ...rejected } : null;
}
