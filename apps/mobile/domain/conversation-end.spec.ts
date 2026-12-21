import { describe, expect, it } from 'vitest';
import { daysSinceMyLastTurn, dismissFadeCheck, fadeCheckDue } from './conversation-end';
import { endConnection } from './actions';
import { emptyState } from './fixtures';
import { lapsedByMeTimes } from './ticket-wallet';
import type { Connection, PersonMessage } from './types';

const DAY = 86_400_000;
const start = Date.parse('2026-12-01T10:00:00+09:00');
const at = (days: number) => new Date(start + days * DAY);
const msg = (id: string, from: PersonMessage['from'], days: number): PersonMessage => ({ id, from, text: '말', at: at(days).toISOString() });
const room = (messages: PersonMessage[]): Connection => ({
  id: 'r', name: '서준', photoUri: null, letterId: 'l', connectedAt: at(0).toISOString(), ended: false, celebrated: true, lastReadAt: null, messages,
});
// 대화가 성립했다: 내가 먼저, 상대가 기한 안에 답했다
const established = [msg('a', 'me', 0.1), msg('b', 'them', 0.2)];

describe('대화 성립 뒤 말없이 사라짐 — 끝났는지 알려 주기 (컨셉 v2 4.2 ④)', () => {
  it('내 메시지 뒤로 2일 답이 없을 때 나에게만 묻는다', () => {
    const r = room([...established, msg('c', 'me', 1)]);
    expect(fadeCheckDue(r, at(2.9))).toBe(false);
    expect(fadeCheckDue(r, at(3))).toBe(true);
  });

  it('보내지 못한 내 말은 마지막 차례가 아니다 — 서버가 거절할 "끝났어요"를 보이지 않는다 (Codex 리뷰 12-21)', () => {
    const r = room([...established, { ...msg('c', 'me', 1), failed: true }]);
    expect(fadeCheckDue(r, at(10))).toBe(false);
  });

  it('마지막 말이 상대 것이면(내가 답할 차례) 묻지 않는다 — 사라진 쪽에는 아무것도 보이지 않는다', () => {
    expect(fadeCheckDue(room(established), at(10))).toBe(false);
  });

  it('상대가 약속 제안으로 답했으면 묻지 않는다 — 약속 제안도 답이다', () => {
    const proposal = { ...msg('p', 'them', 1.1), meetingProposal: {} } as PersonMessage;
    expect(fadeCheckDue(room([...established, msg('c', 'me', 1), proposal]), at(5))).toBe(false);
  });

  it('카드에 보이는 날수는 내 마지막 말 뒤로 지난 날이다', () => {
    const r = room([...established, msg('c', 'me', 1)]);
    expect(daysSinceMyLastTurn(r, at(3))).toBe(2);
    expect(daysSinceMyLastTurn(r, at(6.5))).toBe(5);
    expect(daysSinceMyLastTurn(room(established), at(6))).toBeNull();
  });

  it('대화가 성립하기 전에는 첫 답장 기한이 판정하므로 묻지 않는다', () => {
    expect(fadeCheckDue(room([msg('a', 'me', 0.1)]), at(10))).toBe(false);
  });

  it('"더 기다릴게요"를 고르면 내가 새로 말하고 다시 2일이 지날 때까지 묻지 않는다', () => {
    const waited = dismissFadeCheck(room([...established, msg('c', 'me', 1)]));
    expect(fadeCheckDue(waited, at(9))).toBe(false);
    const again = { ...waited, messages: [...waited.messages, msg('d', 'me', 9)] };
    expect(fadeCheckDue(again, at(10.9))).toBe(false);
    expect(fadeCheckDue(again, at(11))).toBe(true);
  });

  it('알려 주면 대화가 끝나고, 나의 무시로 세지 않는다', () => {
    const r = room([...established, msg('c', 'me', 1)]);
    const state = endConnection({ ...emptyState(), connections: [r] }, 'r', at(3), 'faded');
    expect(state.connections[0]).toMatchObject({ ended: true, endKind: 'faded' });
    expect(fadeCheckDue(state.connections[0], at(4))).toBe(false);
    expect(lapsedByMeTimes(state.connections, at(4))).toEqual([]);
  });
});
