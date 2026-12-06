import { describe, expect, it } from 'vitest';
import { emptyState } from './fixtures';
import { partnerPassStreak, passHelpDue, waitingDays, waitingNoteDue, waitRewardDue } from './letter-wait';
import { paidUntil } from './shop';
import type { AppState, Letter } from './types';

const DAY = 86_400_000;
const now = new Date('2026-12-05T10:00:00+09:00');
const ago = (days: number) => new Date(+now - days * DAY).toISOString();
const ready = (days: number): AppState => ({ ...emptyState(),
  galpiMessages: [{ id: 'ready', kind: 'firstIntroReady', from: 'galpi', at: ago(days) }] });
const member = (startedDaysAgo: number) =>
  ({ startedAt: ago(startedDaysAgo), months: 1 as const, period: 0, renews: false });

describe('오래 기다리는 사람 (컨셉 v2 3.5)', () => {
  it('첫 소개 준비 전에는 세지 않고, 준비된 뒤 편지 없는 날을 센다', () => {
    expect(waitingDays(emptyState(), now)).toBe(0);
    expect(waitingDays(ready(12), now)).toBe(12);
  });

  it('지난 편지는 열려 있던 기한까지를 편지가 있던 때로 보고, 답할 편지가 있는 동안은 세지 않는다', () => {
    const closed = { id: 'l1', status: 'passed', sentAt: ago(9), expiresAt: ago(6) } as Letter;
    expect(waitingDays({ ...ready(30), letters: [closed] }, now)).toBe(6);
    const open = { ...closed, status: 'open', expiresAt: new Date(+now + DAY).toISOString() } as Letter;
    expect(waitingDays({ ...ready(30), letters: [open] }, now)).toBe(0);
  });

  it('스스로 멈춘 날과 노쇼로 멈춘 날은 빼고, 겹친 멈춤은 한 번만 뺀다', () => {
    const paused = { ...ready(40), letterPauses: [{ from: ago(30), to: ago(20) }, { from: ago(25), to: ago(15) }] };
    expect(waitingDays(paused, now)).toBe(25);
    const noShow = { ...ready(60), noShowReports: [
      { partnerId: 'a', at: ago(50) }, { partnerId: 'b', at: ago(48) },
    ] };
    // 판정 3일 뒤부터 30일 멈춤 → 60 - 30
    expect(waitingDays(noShow, now)).toBe(30);
  });

  it('정해진 날수가 차면 갈피가 알리고, 알린 뒤에는 다시 그만큼 차야 또 알린다', () => {
    expect(waitingNoteDue(ready(9), now)).toBe(false);
    const state = ready(12);
    expect(waitingNoteDue(state, now)).toBe(true);
    const noted = { ...state, galpiMessages: [...state.galpiMessages, { id: 'w', kind: 'waitingNote' as const, from: 'galpi' as const, at: ago(2) }] };
    expect(waitingNoteDue(noted, now)).toBe(false);
  });

  it('보상은 구독 중인 날만 세고, 7일을 더하며, 한 결제 기간에 두 번까지', () => {
    expect(waitRewardDue(ready(12), null, now)).toBe(false);
    expect(waitRewardDue(ready(30), member(5), now)).toBe(false);
    const sub = member(14);
    expect(waitRewardDue(ready(12), sub, now)).toBe(true);
    const once = { ...sub, waitRewards: [{ at: ago(11), period: 0 }] };
    expect(+paidUntil(once) - +paidUntil(sub)).toBe(7 * DAY);
    expect(waitRewardDue(ready(30), once, now)).toBe(true);
    const twice = { ...sub, waitRewards: [{ at: ago(25), period: 0 }, { at: ago(12), period: 0 }] };
    expect(waitRewardDue(ready(30), twice, now)).toBe(false);
  });

  it('이미 끝난 구독은 보상으로 늘려 되살리지 않는다', () => {
    // 40일 전 시작한 1개월 구독(갱신 꺼짐)은 끝났다. 기다린 날이 차도 보상하지 않는다
    expect(waitRewardDue(ready(30), member(40), now)).toBe(false);
  });
});

describe('연속 넘겨짐 도움 (컨셉 v2 3.5 ②)', () => {
  const letter = (id: string, days: number, status: Letter['status'], extra: Partial<Letter> = {}) =>
    ({ id, sentAt: ago(days), expiresAt: ago(days - 3), status, ...extra }) as Letter;

  it('내가 넘긴 편지와 만료는 건너뛰고, 상대가 관심을 보인 편지에서 끊는다', () => {
    const letters = [letter('1', 20, 'partnerDeclined'), letter('2', 16, 'connected'), letter('3', 12, 'partnerDeclined'),
      letter('4', 9, 'passed'), letter('5', 6, 'expired'), letter('6', 3, 'partnerDeclined')];
    expect(partnerPassStreak(letters).map(l => l.id)).toEqual(['6', '3']);
    expect(partnerPassStreak([...letters, letter('7', 1, 'open', { otherAgreedToShare: true })]).map(l => l.id)).toEqual([]);
  });

  it('세 번째 넘겨짐에서 한 번 묻고, 같은 흐름에서는 다시 묻지 않는다', () => {
    const three = [letter('1', 12, 'partnerDeclined'), letter('2', 8, 'partnerDeclined'), letter('3', 4, 'partnerDeclined')];
    expect(passHelpDue({ letters: three.slice(1), galpiMessages: [] })).toBe(false);
    expect(passHelpDue({ letters: three, galpiMessages: [] })).toBe(true);
    const asked = [{ id: 'h', kind: 'passHelp' as const, from: 'galpi' as const, at: ago(3), answer: 'no' as const }];
    expect(passHelpDue({ letters: [...three, letter('4', 1, 'partnerDeclined')], galpiMessages: asked })).toBe(false);
  });
});
