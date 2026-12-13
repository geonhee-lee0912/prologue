import { describe, expect, it } from 'vitest';
import type { OutsideFacts } from './outside-facts';
import { decideTalk, type GateInput, inputState } from './talk-gate';

const free: OutsideFacts = { member: false, trialActive: false, lastHardMomentAt: null };

/** 알게 된 무료 사용자, 하루 3번, 아직 0번, 열린 대화 없음 */
function gate(over: Partial<GateInput> = {}): GateInput {
  return { gathering: false, facts: free, known: true, limit: 3, used: 0, thread: null, sharing: false, ...over };
}

describe('무료 하루 횟수 (에이전트 설계 9장)', () => {
  const uncounted = { accept: true, counts: false, mustClose: false };

  it('모이는 기간에는 세지 않는다', () => {
    expect(decideTalk(gate({ gathering: true, used: 9 }))).toMatchObject(uncounted);
  });

  it('알아가는 동안은 세지 않는다', () => {
    expect(decideTalk(gate({ known: false, used: 9 }))).toMatchObject(uncounted);
  });

  it('구독·체험은 세지 않는다', () => {
    expect(decideTalk(gate({ facts: { ...free, member: true }, used: 9 }))).toMatchObject(uncounted);
    expect(decideTalk(gate({ facts: { ...free, trialActive: true }, used: 9 }))).toMatchObject(uncounted);
  });

  it('N 이 정해지지 않으면 세지 않는다', () => {
    expect(decideTalk(gate({ limit: null, used: 9 }))).toMatchObject(uncounted);
  });

  it('구독 여부를 모르면(서버에 정보 없음) 무료로 본다', () => {
    expect(decideTalk(gate({ facts: { ...free, member: null } }))).toMatchObject({ accept: true, counts: true });
  });

  it('갈피가 연 대화는 다 차도 받고 세지 않는다', () => {
    expect(decideTalk(gate({ thread: 'galpi', used: 3 }))).toEqual({ accept: true, counts: false, opensUserThread: false, mustClose: false });
  });

  it('사용자가 연 대화는 주고받을 때마다 센다', () => {
    expect(decideTalk(gate())).toEqual({ accept: true, counts: true, opensUserThread: true, mustClose: false });
    expect(decideTalk(gate({ thread: 'user', used: 1 }))).toEqual({ accept: true, counts: true, opensUserThread: false, mustClose: false });
  });

  it('세 번째 말에서 다 차면 맺으라고 한다', () => {
    expect(decideTalk(gate({ thread: 'user', used: 2 }))).toEqual({ accept: true, counts: true, opensUserThread: false, mustClose: true });
  });

  it('다 찼어도 이야기 중이면 맺지 않고 받는다', () => {
    expect(decideTalk(gate({ thread: 'user', used: 2, sharing: true }))).toMatchObject({ accept: true, mustClose: false });
    expect(decideTalk(gate({ thread: 'user', used: 3, sharing: true }))).toEqual({ accept: true, counts: false, opensUserThread: false, mustClose: false });
    expect(decideTalk(gate({ thread: 'user', used: 3 }))).toEqual({ accept: true, counts: false, opensUserThread: false, mustClose: true });
  });

  it('다 차고 맺은 뒤 새로 열면 거절한다', () => {
    expect(decideTalk(gate({ thread: null, used: 3 }))).toEqual({ accept: false });
  });

  it('입력 상태는 free·reply_only·closed 셋이다', () => {
    expect(inputState(gate({ used: 2 }))).toBe('free');
    expect(inputState(gate({ gathering: true, used: 9 }))).toBe('free');
    expect(inputState(gate({ used: 3, thread: 'galpi' }))).toBe('reply_only');
    expect(inputState(gate({ used: 3, thread: 'user' }))).toBe('reply_only');
    expect(inputState(gate({ used: 3 }))).toBe('closed');
  });
});
