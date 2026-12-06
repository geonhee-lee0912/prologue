/**
 * 오래 기다리는 사람 — 컨셉 v2 3.5
 *
 * 편지를 받을 수 있던 날만 센다. 답할 편지가 있는 동안, 스스로 소개를 멈춘 동안, 노쇼로 멈춘 동안은 세지 않는다.
 * 지난 편지는 열려 있던 기한까지를 편지가 있던 때로 본다(모의: 실제로 닫힌 시각은 서버가 안다).
 * 정해진 날수만큼 편지가 없으면 갈피가 사실을 알리고, 구독자는 기간을 정해진 날수만큼 늘린 뒤 세기를 처음부터 다시 한다.
 */
import { POLICY } from '@prologue/shared/policy';
import { pinnedLetter } from './letters';
import { noShowPauseRange } from './no-show';
import { paidUntil, type ShopLedger } from './shop';
import type { AppState } from './types';

const DAY = 86_400_000;
type WaitState = Pick<AppState, 'letters' | 'galpiMessages' | 'letterPauses' | 'noShowReports' | 'noShowAppeal' | 'launch'>;
type Membership = NonNullable<ShopLedger['membership']>;

/** 지금 이어지는 기다림이 시작된 시각. 답할 편지가 있거나 아직 소개 준비 전이면 null */
export function waitingStart(state: WaitState, now: Date): number | null {
  if (state.launch.openedAt === null || pinnedLetter(state.letters, now)) return null;
  const marks = [
    Date.parse(state.launch.openedAt),
    ...state.letters.map(letter => Math.min(Date.parse(letter.expiresAt), +now)),
    ...state.galpiMessages.filter(m => m.kind === 'firstIntroReady').map(m => Date.parse(m.at)),
  ];
  return marks.length > 1 ? Math.max(...marks) : null;
}

/** since 이후(기본: 기다림 시작) 편지를 받을 수 있던 온전한 날 수 */
export function waitingDays(state: WaitState, now: Date, since = 0): number {
  const begun = waitingStart(state, now);
  if (begun === null) return 0;
  const start = Math.max(begun, since);
  if (start >= +now) return 0;
  const noShow = noShowPauseRange(state, now);
  const pauses = [
    ...state.letterPauses.map(p => ({ from: Date.parse(p.from), until: p.to ? Date.parse(p.to) : +now })),
    ...(noShow ? [noShow] : []),
  ];
  // 겹친 멈춤을 두 번 빼지 않도록 시간순으로 합친다
  let excluded = 0;
  let cursor = start;
  for (const { from, until } of pauses.sort((a, b) => a.from - b.from)) {
    const lo = Math.max(from, cursor);
    const hi = Math.min(until, +now);
    if (hi > lo) { excluded += hi - lo; cursor = hi; }
  }
  return Math.floor((+now - start - excluded) / DAY);
}

const lastNoteAt = (state: Pick<AppState, 'galpiMessages'>) =>
  Math.max(0, ...state.galpiMessages.filter(m => m.kind === 'waitingNote').map(m => Date.parse(m.at)));

/** 갈피가 기다림을 알릴 때인가 — 지난 알림 뒤로 다시 정해진 날수가 찼을 때 */
export const waitingNoteDue = (state: WaitState, now: Date) =>
  waitingDays(state, now, lastNoteAt(state)) >= POLICY.waiting.noLetterDays;

/** 기다림 보상을 줄 때인가 — 구독 중인 날만, 지난 보상 뒤로 다시 세고, 한 결제 기간에 정해진 횟수까지. 이미 끝난 구독은 늘려 되살리지 않는다 */
export function waitRewardDue(state: WaitState, membership: Membership | null, now: Date): boolean {
  if (!membership || membership.grace || +paidUntil(membership) <= +now) return false;
  const rewards = membership.waitRewards ?? [];
  if (rewards.filter(r => r.period === membership.period).length >= POLICY.waiting.rewardsPerPeriod) return false;
  const since = Math.max(Date.parse(membership.startedAt), ...rewards.map(r => Date.parse(r.at)));
  return waitingDays(state, now, since) >= POLICY.waiting.noLetterDays;
}

/**
 * 상대가 연속으로 넘긴 편지들(최근 것부터). 내가 넘긴 편지·만료된 편지·진행 중인 편지는 건너뛰고,
 * 상대가 관심을 보인 편지(공개 동의·연결)에서 끊는다 (컨셉 v2 3.5 ②)
 */
export function partnerPassStreak(letters: AppState['letters']) {
  const streak: AppState['letters'] = [];
  for (const letter of [...letters].sort((a, b) => Date.parse(b.sentAt) - Date.parse(a.sentAt))) {
    if (letter.status === 'partnerDeclined') streak.push(letter);
    else if (letter.status === 'connected' || letter.status === 'profileOpen' || letter.otherAgreedToShare) break;
  }
  return streak;
}

/** 이번 연속 넘겨짐에서 아직 묻지 않았으면 갈피가 먼저 묻는다. 한 번 물은 뒤로는 같은 흐름에서 다시 묻지 않는다 */
export function passHelpDue(state: Pick<AppState, 'letters' | 'galpiMessages'>): boolean {
  const streak = partnerPassStreak(state.letters);
  if (streak.length < POLICY.waiting.passStreakForHelp) return false;
  const began = Date.parse(streak.at(-1)!.sentAt);
  return !state.galpiMessages.some(m => m.kind === 'passHelp' && Date.parse(m.at) >= began);
}
