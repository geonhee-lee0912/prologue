import { describe, expect, it } from 'vitest';
import { connectionTicketOutcome, ticketStatus } from './ticket-wallet';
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
const ticket = { id: 'ticket', kind: 'regular' as const, expiresAt: after(96).toISOString() };

describe('연결권 예약·정산', () => {
  it('48시간 동안 첫인사가 없거나 뒤늦게 도착하면 사용 처리', () => {
    expect(connectionTicketOutcome(room(), after(47)).stage).toBe('firstGreeting');
    expect(connectionTicketOutcome(room([message('system', 1), message('me', 48)]), after(48))).toEqual({ stage: 'noGreeting', status: 'used' });
  });
  it('먼저 인사한 사람만 72시간 뒤 복원, 이전 만료일 이후에는 사용 불가', () => {
    const sent = room([message('me', 1), message('them', 75)]);
    expect(connectionTicketOutcome(sent, after(72)).stage).toBe('firstReply');
    expect(ticketStatus(ticket, [letter], [sent], after(74))).toBe('restored');
    expect(ticketStatus(ticket, [letter], [sent], after(98))).toBe('restoredExpired');
    expect(connectionTicketOutcome(room([message('them', 1)]), after(74)).status).toBe('used');
  });
  it('원래 유효기간이 지나도 예약 결과를 먼저 확인한다', () => {
    expect(ticketStatus({ ...ticket, expiresAt: after(1).toISOString() }, [letter], [room()], after(3))).toBe('held');
  });
  it('인사 기한 전 연결 종료를 답장하지 않은 것으로 사후 판정하지 않는다', () => {
    const closed = { ...room(), ended: true, endedAt: after(4).toISOString() };
    expect(connectionTicketOutcome(closed, after(72))).toEqual({ stage: 'unknown', status: 'held' });
  });
  it.each([
    { messages: [] }, { messages: [message('me', 1)] }, { messages: [message('them', 1)] },
  ])('기한 내 자진 종료는 종료한 당사자의 예약만 사용한다 (%#)', ({ messages }) => {
      const closed = { ...room(messages), ended: true, endedAt: after(4).toISOString() };
      expect(ticketStatus(ticket, [letter], [{ ...closed, endKind: 'me' }], after(80))).toBe('used');
      expect(ticketStatus(ticket, [letter], [{ ...closed, endKind: 'them' }], after(80))).toBe('restored');
      expect(ticketStatus(ticket, [letter], [{ ...closed, endKind: 'them' }], after(100))).toBe('restoredExpired');
      expect(ticketStatus(ticket, [letter], [{ ...closed, endKind: 'review' }], after(100))).toBe('review');
    });
  it('이미 무응답 기한이 지났거나 대화가 성립했다면 나중에 닫아도 기존 결과를 유지한다', () => {
    const close = (messages: PersonMessage[], endHour: number): Connection =>
      ({ ...room(messages), ended: true, endedAt: after(endHour).toISOString(), endKind: 'them' });
    expect(connectionTicketOutcome(close([], 48), after(50)).status).toBe('used');
    expect(connectionTicketOutcome(close([message('me', 1)], 73), after(90)).status).toBe('restored');
    expect(connectionTicketOutcome(close([message('me', 1), message('them', 2)], 5), after(30)).status).toBe('used');
    expect(ticketStatus(ticket, [letter], [{ ...close([message('me', 1), message('them', 2)], 5), endKind: 'me' }], after(30))).toBe('used');
    const invitation = { ...letter, reservedTicketId: undefined, invitedWithSpecialTicket: true };
    expect(ticketStatus(ticket, [invitation], [close([], 4)], after(40))).toBe('available');
  });
  it('기한 안에 첫 답장이 오가면 대화 성립으로 보고 바로 차감한다', () => {
    expect(connectionTicketOutcome(room([message('me', 1), message('them', 2)]), after(3))).toEqual({ stage: 'established', status: 'used' });
    expect(connectionTicketOutcome(room([message('them', 1), message('me', 70)]), after(71))).toEqual({ stage: 'established', status: 'used' });
    expect(ticketStatus(ticket, [letter], [room([message('me', 1), message('them', 2)])], after(3))).toBe('used');
  });
});
