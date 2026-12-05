import { describe, expect, it } from 'vitest';
import { connectionTicketOutcome, ticketRequiredForNextConnection, ticketStatus } from './ticket-wallet';
import { createLetter } from './letters';
import { profile } from './fixtures';
import type { Connection, PersonMessage, Letter } from './types';

const start = new Date(2026, 10, 1, 15);
const after = (hours: number) => new Date(+start + hours * 3_600_000);
const message = (from: PersonMessage['from'], hour: number): PersonMessage =>
  ({ id: `${from}-${hour}`, text: '인사', at: after(hour).toISOString(), from });
const room = (messages: PersonMessage[] = []): Connection => ({
  id: 'room', name: '상대', photoUri: null, letterId: 'letter', connectedAt: start.toISOString(),
  ended: false, celebrated: true, lastReadAt: null, messages,
});
const letter: Letter = {
  ...createLetter({ id: 'letter', sentAt: start, candidates: [{ id: 'guest', storyLine: '산책' }], profiles: { guest: profile('상대') } }),
  status: 'connected', reservedTicketId: 'ticket',
};
const ticket = { id: 'ticket', kind: 'regular' as const };

describe('연결권 예약·정산', () => {
  it('48시간 동안 첫인사가 없거나 뒤늦게 도착하면 사용 처리', () => {
    expect(connectionTicketOutcome(room(), after(47)).stage).toBe('firstGreeting');
    expect(connectionTicketOutcome(room([message('system', 1), message('me', 48)]), after(48)))
      .toEqual({ stage: 'noGreeting', status: 'used', lapsedAt: +after(48) });
  });
  it('먼저 인사한 사람만 첫 답장 기한(48시간) 뒤 돌려받는다', () => {
    const sent = room([message('me', 1), message('them', 51)]);
    expect(connectionTicketOutcome(sent, after(48)).stage).toBe('firstReply');
    expect(ticketStatus(ticket, [letter], [sent], after(50))).toBe('restored');
    expect(connectionTicketOutcome(room([message('them', 1)]), after(74)).status).toBe('used');
  });
  it('산 연결권은 만료되지 않는다', () => {
    expect(ticketStatus(ticket, [], [], after(24 * 365 * 3))).toBe('available');
  });
  it('인사 기한 전 연결 종료를 답장하지 않은 것으로 사후 판정하지 않는다', () => {
    const closed = { ...room(), ended: true, endedAt: after(4).toISOString() };
    expect(connectionTicketOutcome(closed, after(72))).toEqual({ stage: 'unknown', status: 'held' });
  });
  it.each([
    { messages: [] }, { messages: [message('me', 1)] }, { messages: [message('them', 1)] },
  ])('첫 답장 전 자진 종료는 종료한 당사자의 예약만 사용한다 (%#)', ({ messages }) => {
      const closed = { ...room(messages), ended: true, endedAt: after(4).toISOString() };
      expect(ticketStatus(ticket, [letter], [{ ...closed, endKind: 'me' }], after(80))).toBe('used');
      expect(ticketStatus(ticket, [letter], [{ ...closed, endKind: 'them' }], after(80))).toBe('restored');
      expect(ticketStatus(ticket, [letter], [{ ...closed, endKind: 'review' }], after(100))).toBe('review');
    });
  it('이미 무응답 기한이 지났거나 연결이 성립했다면 나중에 닫아도 기존 결과를 유지한다', () => {
    const close = (messages: PersonMessage[], endHour: number): Connection =>
      ({ ...room(messages), ended: true, endedAt: after(endHour).toISOString(), endKind: 'them' });
    expect(connectionTicketOutcome(close([], 48), after(50)).status).toBe('used');
    expect(connectionTicketOutcome(close([message('me', 1)], 73), after(90)).status).toBe('restored');
    expect(connectionTicketOutcome(close([message('me', 1), message('them', 2)], 5), after(30)).status).toBe('used');
  });
  it('상대가 첫 답장을 보낸 순간 연결 1회로 쓴다 (컨셉 v2 3.4)', () => {
    expect(connectionTicketOutcome(room([message('me', 1)]), after(10)).stage).toBe('firstReply');
    expect(connectionTicketOutcome(room([message('me', 1), message('them', 2)]), after(10))).toEqual({ stage: 'established', status: 'used' });
  });
});

describe('멤버십 중 무시한 뒤 다음 연결 (컨셉 v2 4.3)', () => {
  const free: Letter = { ...letter, reservedTicketId: undefined };
  const later = (id: string, hour: number, messages: PersonMessage[] = []): Connection =>
    ({ ...room(messages), id, letterId: id, connectedAt: after(hour).toISOString() });

  it('연결권 없이 이어진 연결에서 상대 첫 메시지에 답하지 않으면 다음 한 번은 연결권이 필요하다', () => {
    const ignored = room([message('them', 1)]);
    expect(ticketRequiredForNextConnection([free], [ignored], after(48))).toBe(false);
    expect(ticketRequiredForNextConnection([free], [ignored], after(49))).toBe(true);
  });
  it('둘 다 첫인사를 하지 않아도 무시로 본다. 내가 먼저 보냈는데 상대가 답하지 않은 건 아니다', () => {
    expect(ticketRequiredForNextConnection([free], [room()], after(49))).toBe(true);
    expect(ticketRequiredForNextConnection([free], [room([message('me', 1)])], after(60))).toBe(false);
  });
  it('연결권으로 한 번 이어지면 풀리고, 연결권으로 이어진 연결의 무시는 그 연결권으로 값을 치른다', () => {
    const paid: Letter = { ...letter, id: 'paid', reservedTicketId: 'ticket' };
    const ignored = room([message('them', 1)]);
    expect(ticketRequiredForNextConnection([free, paid], [ignored, later('paid', 60)], after(70))).toBe(false);
    expect(ticketRequiredForNextConnection([letter], [ignored], after(70))).toBe(false);
  });
  it('넘기기만으로는 풀리지 않는다', () => {
    const passed: Letter = { ...letter, id: 'passed', status: 'passed', reservedTicketId: undefined };
    expect(ticketRequiredForNextConnection([free, passed], [room([message('them', 1)])], after(70))).toBe(true);
  });
});
