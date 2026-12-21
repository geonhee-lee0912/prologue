import { describe, expect, it } from 'vitest';
import { lapsedOutcome, outcomeOnEnd, outcomeOnSend, type OutcomeFacts } from './room-rules';

const H = 3_600_000;
const T0 = new Date('2026-12-22T00:00:00Z');
const at = (hours: number) => new Date(T0.getTime() + hours * H);
const fresh: OutcomeFacts = { connectedAt: T0, firstMessageAt: null, firstMessageBy: null, outcome: null };
const greeted: OutcomeFacts = { ...fresh, firstMessageAt: at(1), firstMessageBy: 'a' };

describe('대화 결과 판정 — 사람과의 대화 설계 5장', () => {
  it('첫 메시지를 남긴다', () => {
    expect(outcomeOnSend(fresh, 'a', at(1))).toEqual({ firstMessage: true });
  });

  it('첫 메시지 뒤 48시간 안에 상대가 답하면 성립', () => {
    const now = new Date(at(49).getTime() - 1);
    expect(outcomeOnSend(greeted, 'b', now)).toEqual({ outcome: 'established', outcomeAt: now });
  });

  it('정확히 48시간째의 답은 기한이 지난 것이다', () => {
    expect(lapsedOutcome(greeted, at(49))).toEqual({ outcome: 'noReply', at: at(49) });
    // 매시 회차보다 답이 먼저 와도 결과는 같다
    expect(outcomeOnSend(greeted, 'b', at(49))).toEqual({ outcome: 'noReply', outcomeAt: at(49) });
  });

  it('같은 사람이 또 보내면 성립이 아니다', () => {
    expect(outcomeOnSend(greeted, 'a', at(2))).toEqual({});
  });

  it('아무도 보내지 않고 48시간이면 아무도 인사 안 함, 시각은 기한이다', () => {
    expect(lapsedOutcome(fresh, new Date(at(48).getTime() - 1))).toBeNull();
    expect(lapsedOutcome(fresh, at(60))).toEqual({ outcome: 'noGreeting', at: at(48) });
  });

  it('48시간 뒤의 첫 메시지는 첫인사가 아니다 — 앱 판정과 같다', () => {
    expect(outcomeOnSend(fresh, 'a', at(50))).toEqual({ firstMessage: true, outcome: 'noGreeting', outcomeAt: at(48) });
    expect(lapsedOutcome({ ...fresh, firstMessageAt: at(50), firstMessageBy: 'a' }, at(51))).toEqual({ outcome: 'noGreeting', at: at(48) });
  });

  it('한 번 정해진 결과는 어느 판정도 바꾸지 않는다', () => {
    const settled: OutcomeFacts = { ...greeted, outcome: 'established' };
    expect(outcomeOnSend(settled, 'b', at(2))).toEqual({});
    expect(lapsedOutcome(settled, at(100))).toBeNull();
    expect(outcomeOnEnd(settled, false)).toBeNull();
    expect(outcomeOnEnd(settled, true)).toBeNull();
  });

  it('결과 전에 끝내면 중간에 끝냄, 신고한 사람이 끝내면 따로 검토', () => {
    expect(outcomeOnEnd(greeted, false)).toBe('endedEarly');
    expect(outcomeOnEnd(fresh, true)).toBe('review');
  });

  it('연결 시각이 없는 편지는 판정하지 않는다', () => {
    expect(lapsedOutcome({ ...fresh, connectedAt: null }, at(100))).toBeNull();
  });
});
