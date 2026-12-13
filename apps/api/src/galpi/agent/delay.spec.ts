import { describe, expect, expectTypeOf, it } from 'vitest';
import { type DelayInput, isLateNight, replyDelay } from './delay';

/** 한국 시간 낮 12시 */
const NOON = new Date('2026-12-13T03:00:00Z');
const base: DelayInput = { choiceAnswer: false, sharing: false, dayBatches: 3, now: NOON };

describe('텀 (에이전트 설계 7.1)', () => {
  it('선택지로 고른 답은 바로 답한다', () => {
    expect(replyDelay({ ...base, choiceAnswer: true, dayBatches: 100 })).toEqual({ tier: 'now', ms: 0 });
  });

  it('이야기를 들려주는 중이면 짧게', () => {
    expect(replyDelay({ ...base, sharing: true })).toEqual({ tier: 'short', ms: 1_500 });
  });

  it('보통 대화는 몇 초', () => {
    expect(replyDelay(base)).toEqual({ tier: 'normal', ms: 4_000 });
  });

  it('오늘 대화가 길어지면 몇 분 이상', () => {
    expect(replyDelay({ ...base, dayBatches: 40 }, () => 0)).toEqual({ tier: 'long', ms: 180_000 });
    expect(replyDelay({ ...base, dayBatches: 40, sharing: true }, () => 1)).toEqual({ tier: 'long', ms: 480_000 });
  });

  it('밤늦은 시간(한국 23시~6시)에는 길게', () => {
    const elevenPm = new Date('2026-12-13T14:30:00Z');
    expect(isLateNight(elevenPm)).toBe(true);
    expect(isLateNight(new Date('2026-12-13T21:00:00Z'))).toBe(false); // 한국 6시
    expect(isLateNight(new Date('2026-12-13T13:59:00Z'))).toBe(false); // 한국 22:59
    expect(replyDelay({ ...base, now: elevenPm }, () => 0.5).tier).toBe('long');
  });

  it('입력에 구독 여부가 없다 — 누구에게나 같다', () => {
    expectTypeOf<DelayInput>().not.toHaveProperty('member');
    expectTypeOf<DelayInput>().not.toHaveProperty('trialActive');
  });
});
