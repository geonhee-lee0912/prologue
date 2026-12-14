import { describe, expect, it } from 'vitest';
import { type PitchInput, pitchDue } from './pitch';

const NOW = new Date('2026-12-13T03:00:00Z');
const daysAgo = (n: number) => new Date(NOW.getTime() - n * 86_400_000);

/** 알게 된 무료 사용자, 꺼낸 적 없음 */
function input(over: Partial<PitchInput> = {}): PitchInput {
  return {
    gathering: false,
    facts: { member: false, trialActive: false, lastHardMomentAt: null },
    known: true,
    pitchLastAt: null,
    pitchRestUntil: null,
    sensitiveJustNow: false,
    sharing: false,
    now: NOW,
    ...over,
  };
}

describe('구독 이야기 — 가끔 먼저 (에이전트 설계 12장)', () => {
  it('조건이 다 맞으면 꺼낸다', () => {
    expect(pitchDue(input())).toBe(true);
  });

  it('모이는 기간에는 꺼내지 않는다', () => {
    expect(pitchDue(input({ gathering: true }))).toBe(false);
  });

  it('구독 여부를 모르면 꺼내지 않는다', () => {
    expect(pitchDue(input({ facts: { member: null, trialActive: false, lastHardMomentAt: null } }))).toBe(false);
  });

  it('구독·체험 중이거나 알아가는 중이면 꺼내지 않는다', () => {
    expect(pitchDue(input({ facts: { member: true, trialActive: false, lastHardMomentAt: null } }))).toBe(false);
    expect(pitchDue(input({ facts: { member: false, trialActive: true, lastHardMomentAt: null } }))).toBe(false);
    expect(pitchDue(input({ known: false }))).toBe(false);
  });

  it('14일 안에 꺼냈으면 다시 꺼내지 않는다', () => {
    expect(pitchDue(input({ pitchLastAt: daysAgo(13) }))).toBe(false);
    expect(pitchDue(input({ pitchLastAt: daysAgo(14) }))).toBe(true);
  });

  it('나중에·한동안 묻지 마로 쉬는 동안 꺼내지 않는다', () => {
    expect(pitchDue(input({ pitchRestUntil: new Date(NOW.getTime() + 1) }))).toBe(false);
    expect(pitchDue(input({ pitchRestUntil: NOW }))).toBe(true);
  });

  it('힘든 순간 뒤 3일은 꺼내지 않는다', () => {
    const facts = (at: Date) => ({ member: false, trialActive: false, lastHardMomentAt: at });
    expect(pitchDue(input({ facts: facts(daysAgo(2)) }))).toBe(false);
    expect(pitchDue(input({ facts: facts(daysAgo(3)) }))).toBe(true);
  });

  it('민감한 이야기 직후·이야기 중에는 꺼내지 않는다', () => {
    expect(pitchDue(input({ sensitiveJustNow: true }))).toBe(false);
    expect(pitchDue(input({ sharing: true }))).toBe(false);
  });
});
