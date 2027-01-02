import { describe, expect, it } from 'vitest';
import { canReceive, kstDayStart, kstWeekStart, mutualFit, queueOrder, type History, type Member } from './rules';

const READY = new Date('2026-12-01T00:00:00Z');

function member(over: Partial<Member> = {}): Member {
  return {
    id: 'a',
    gender: 'female',
    targetGender: 'male',
    age: 30,
    targetAgeMin: null,
    targetAgeMax: null,
    meetingAreas: ['서울'],
    plan: 'free',
    readyAt: READY,
    lastLetterAt: null,
    ...over,
  };
}

function history(over: Partial<History> = {}): History {
  return { unanswered: false, lettersToday: 0, lettersThisWeek: 0, pairedWith: new Set(), blockedWith: new Set(), ...over };
}

const her = member({ id: 'her' });
const him = member({ id: 'him', gender: 'male', targetGender: 'female' });

describe('양방향 거르기', () => {
  it('서로 원하는 성별이고 지역이 겹치면 후보다', () => {
    expect(mutualFit(her, him, history())).toBe(true);
  });

  it('성별이 한쪽만 맞으면 후보가 아니다', () => {
    expect(mutualFit(her, { ...him, targetGender: 'male' }, history())).toBe(false);
    expect(mutualFit({ ...her, targetGender: 'female' }, him, history())).toBe(false);
  });

  it('나이 범위가 비어 있으면 그 조건은 없다', () => {
    expect(mutualFit({ ...her, targetAgeMin: null, targetAgeMax: null }, { ...him, age: 45 }, history())).toBe(true);
    expect(mutualFit({ ...her, targetAgeMin: 28, targetAgeMax: null }, { ...him, age: 45 }, history())).toBe(true);
    expect(mutualFit({ ...her, targetAgeMin: null, targetAgeMax: 35 }, { ...him, age: 36 }, history())).toBe(false);
  });

  it('상대 범위 밖이면 내 범위 안이어도 아니다', () => {
    const a = { ...her, age: 30, targetAgeMin: 28, targetAgeMax: 35 };
    const b = { ...him, age: 32, targetAgeMin: 25, targetAgeMax: 29 };
    expect(mutualFit(a, b, history())).toBe(false);
    expect(mutualFit(a, { ...b, targetAgeMax: 30 }, history())).toBe(true);
  });

  it('만날 지역이 하나도 안 겹치면 아니다', () => {
    expect(mutualFit(her, { ...him, meetingAreas: ['부산'] }, history())).toBe(false);
    expect(mutualFit({ ...her, meetingAreas: ['서울', '경기'] }, { ...him, meetingAreas: ['경기'] }, history())).toBe(true);
  });

  it('차단은 어느 쪽이든 막는다', () => {
    expect(mutualFit(her, him, history({ blockedWith: new Set(['him']) }))).toBe(false);
  });

  it('한 번 소개된 쌍은 다시 후보가 아니다', () => {
    expect(mutualFit(her, him, history({ pairedWith: new Set(['him']) }))).toBe(false);
  });

  it('자기 자신은 후보가 아니다', () => {
    expect(mutualFit(her, { ...her }, history())).toBe(false);
  });
});

describe('받을 수 있는가', () => {
  it('수락하고 기다리는 편지는 막지 않고, 답하지 않은 편지는 막는다', () => {
    expect(canReceive(her, history({ unanswered: false }))).toBe(true);
    expect(canReceive(her, history({ unanswered: true }))).toBe(false);
  });

  it('하루 1통', () => {
    expect(canReceive({ ...her, plan: 'member' }, history({ lettersToday: 1, lettersThisWeek: 1 }))).toBe(false);
  });

  it('무료는 주 1통, 구독은 주 3통', () => {
    expect(canReceive(her, history({ lettersThisWeek: 1 }))).toBe(false);
    expect(canReceive({ ...her, plan: 'member' }, history({ lettersThisWeek: 2 }))).toBe(true);
    expect(canReceive({ ...her, plan: 'member' }, history({ lettersThisWeek: 3 }))).toBe(false);
  });
});

describe('차례', () => {
  it('오래 기다린 순, 편지를 받은 적 없으면 준비를 마친 때부터', () => {
    const old = member({ id: 'c', readyAt: new Date('2026-11-01T00:00:00Z') });
    const gotLetter = member({ id: 'b', readyAt: new Date('2026-10-01T00:00:00Z'), lastLetterAt: new Date('2026-12-10T00:00:00Z') });
    const fresh = member({ id: 'a', readyAt: new Date('2026-12-05T00:00:00Z') });
    expect(queueOrder([fresh, gotLetter, old]).map((m) => m.id)).toEqual(['c', 'a', 'b']);
  });

  it('같은 때면 id 순', () => {
    expect(queueOrder([member({ id: 'b' }), member({ id: 'a' })]).map((m) => m.id)).toEqual(['a', 'b']);
  });
});

describe('한국 시간 경계', () => {
  it('하루는 한국 자정부터', () => {
    // 한국 12-21 08:30 = UTC 12-20 23:30
    expect(kstDayStart(new Date('2026-12-20T23:30:00Z')).toISOString()).toBe('2026-12-20T15:00:00.000Z');
  });

  it('주는 한국 월요일 자정부터', () => {
    // 2026-12-21 은 월요일. 한국 12-27(일) 23:00 → 그 주 월요일 12-21 00:00 KST
    expect(kstWeekStart(new Date('2026-12-27T14:00:00Z')).toISOString()).toBe('2026-12-20T15:00:00.000Z');
    // 한국 12-21(월) 00:10 → 같은 날
    expect(kstWeekStart(new Date('2026-12-20T15:10:00Z')).toISOString()).toBe('2026-12-20T15:00:00.000Z');
  });
});

describe('편지가 줄었을 때 (무시·노쇼·기다림 설계 4.2)', () => {
  const NOW = new Date('2026-12-21T05:00:00Z');
  const daysAgo = (d: number) => new Date(NOW.getTime() - d * 86_400_000);

  it('구독은 주 2통까지', () => {
    const m = member({ plan: 'member', lastLetterAt: daysAgo(1) });
    expect(canReceive(m, history({ lettersThisWeek: 1 }), NOW)).toBe(true);
    expect(canReceive(m, history({ lettersThisWeek: 2 }), NOW)).toBe(false);
    expect(canReceive(m, history({ lettersThisWeek: 2 }))).toBe(true);
  });

  it('무료는 마지막으로 받은 편지가 14일 안이면 받지 않는다 — 소개에서 빠지지는 않는다', () => {
    expect(canReceive(member({ lastLetterAt: daysAgo(13.9) }), history(), NOW)).toBe(false);
    expect(canReceive(member({ lastLetterAt: daysAgo(14) }), history(), NOW)).toBe(true);
    expect(canReceive(member({ lastLetterAt: null }), history(), NOW)).toBe(true);
    expect(canReceive(member({ lastLetterAt: daysAgo(8) }), history())).toBe(true);
  });
});
