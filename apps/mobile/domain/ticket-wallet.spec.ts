import { describe, expect, it } from 'vitest';
import { connectionTicketOutcome, ignoreCapCut, ticketRequiredForNextConnection, ticketStatus } from './ticket-wallet';
import { createLetter } from './letters';
import { remainingIntroductions } from './introduction-criteria';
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
  it('보내는 중이거나 보내지 못한 내 답은 첫 답장으로 세지 않는다 — 서버에 없는 말이다 (Codex 리뷰 12-21)', () => {
    const failed = { ...message('me', 2), failed: true as const };
    const sending = { ...message('me', 3), id: 'me-sending', sending: true as const };
    expect(connectionTicketOutcome(room([message('them', 1), failed, sending]), after(4)).stage).toBe('firstReply');
    expect(connectionTicketOutcome(room([failed]), after(4)).stage).toBe('firstGreeting');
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
  it('이어진 시각을 모르는 연결권 연결은 순서를 흔들지 않는다', () => {
    const paid: Letter = { ...letter, id: 'paid', reservedTicketId: 'ticket' };
    const unknown = { ...later('paid', 60), connectedAt: undefined };
    const ignored = room([message('them', 1)]);
    expect(ticketRequiredForNextConnection([free, paid], [unknown, ignored], after(70))).toBe(true);
    expect(ticketRequiredForNextConnection([free, paid], [ignored, unknown], after(70))).toBe(true);
  });
  it('넘기기만으로는 풀리지 않는다', () => {
    const passed: Letter = { ...letter, id: 'passed', status: 'passed', reservedTicketId: undefined };
    expect(ticketRequiredForNextConnection([free, passed], [room([message('them', 1)])], after(70))).toBe(true);
  });
});

describe('무시 반복 — 90일 안 두 번이면 30일 동안 주 편지 한 통 줄임 (컨셉 v2 4.3)', () => {
  const day = 24;
  const ignoredAt = (id: string, startHour: number): Connection =>
    ({ ...room([{ id: `${id}-hi`, text: '안녕하세요', at: after(startHour + 1).toISOString(), from: 'them' }]), id, letterId: id,
      connectedAt: after(startHour).toISOString() });

  it('한 번은 줄이지 않고, 90일 안 두 번째부터 30일 동안 줄인다', () => {
    const first = ignoredAt('a', 0);
    const second = ignoredAt('b', 60 * day);
    expect(ignoreCapCut([first], after(10 * day))).toBeNull();
    const lapsed = +after(60 * day + 1 + 48);
    expect(ignoreCapCut([first, second], new Date(lapsed - 1))).toBeNull();
    expect(ignoreCapCut([first, second], new Date(lapsed))).toEqual({ cut: 1, until: lapsed + 30 * 86_400_000 });
    expect(ignoreCapCut([first, second], new Date(lapsed + 30 * 86_400_000))).toBeNull();
  });
  it('무료는 주 1통이고, 줄어든 동안에는 직전 14일 안에 받은 편지가 있으면 0통이다 (에이전트 설계 2장)', () => {
    const now = new Date(2026, 10, 12, 12); // 목요일
    const rooms = [ignoredAt('a', 0), ignoredAt('b', 5 * day)];
    const tenDaysAgo = { ...letter, sentAt: new Date(2026, 10, 2, 12).toISOString() };
    const fifteenDaysAgo = { ...letter, sentAt: new Date(2026, 9, 28, 12).toISOString() };
    const sentMonday = { ...letter, sentAt: new Date(2026, 10, 9, 12).toISOString() };
    expect(remainingIntroductions([tenDaysAgo], now, false)).toBe(1);
    expect(remainingIntroductions([sentMonday], now, false)).toBe(0);
    expect(remainingIntroductions([tenDaysAgo], now, false, rooms)).toBe(0);
    expect(remainingIntroductions([fifteenDaysAgo], now, false, rooms)).toBe(1);
  });
  it('구독은 줄어든 동안 주 3통이 2통이 된다', () => {
    const now = new Date(2026, 10, 12, 12); // 목요일
    const rooms = [ignoredAt('a', 0), ignoredAt('b', 5 * day)];
    const sent = (date: number) => ({ ...letter, sentAt: new Date(2026, 10, date, 12).toISOString() });
    expect(remainingIntroductions([sent(9)], now, true, rooms)).toBe(1);
    expect(remainingIntroductions([sent(9), sent(10)], now, true, rooms)).toBe(0);
    expect(remainingIntroductions([sent(9), sent(10)], now, true)).toBe(1);
  });
  it('90일보다 멀리 떨어진 두 번은 반복으로 보지 않는다', () => {
    expect(ignoreCapCut([ignoredAt('a', 0), ignoredAt('b', 100 * day)], after(101 * day))).toBeNull();
  });
  it('내가 먼저 보냈는데 상대가 답하지 않은 연결은 세지 않는다', () => {
    const unanswered = (id: string, h: number): Connection => ({ ...room([message('me', h + 1)]), id, letterId: id, connectedAt: after(h).toISOString() });
    expect(ignoreCapCut([unanswered('a', 0), unanswered('b', 5 * day)], after(8 * day))).toBeNull();
  });
});
