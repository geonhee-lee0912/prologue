import { POLICY } from '@prologue/shared/policy';
import type { ConnectionTicket } from '@prologue/shared';
import type { Connection, Letter } from './types';

export const ticketNames = { free: '무료 연결권', regular: '일반 연결권', special: '특별 연결권' } as const;

type Outcome = {
  stage: 'firstGreeting' | 'firstReply' | 'conversation' | 'noGreeting' | 'noReply' | 'established' | 'endedEarly' | 'review' | 'unknown';
  status: 'held' | 'used' | 'restored';
  deadline?: number;
  firstFrom?: 'me' | 'them';
};

export function connectionTicketOutcome(room: Connection, now: Date): Outcome {
  const start = Date.parse(room.connectedAt ?? '');
  if (!Number.isFinite(start)) return { stage: 'unknown', status: 'held' };
  const until = room.ended ? Math.min(+now, Date.parse(room.endedAt ?? '')) : +now;
  if (!Number.isFinite(until)) return { stage: 'unknown', status: 'held' };
  const messages = room.messages.filter(m => m.from !== 'system' && !m.meetingProposal
    && Date.parse(m.at) >= start && Date.parse(m.at) <= until);
  const greetingDeadline = start + POLICY.credit.firstGreetingHours * 3_600_000;
  const first = messages[0];
  if (!first || Date.parse(first.at) >= greetingDeadline) {
    if (room.ended && until < greetingDeadline) return earlyEndOutcome(room.endKind);
    return until < greetingDeadline
      ? { stage: 'firstGreeting', status: 'held', deadline: greetingDeadline }
      : { stage: 'noGreeting', status: 'used' };
  }
  const firstFrom = first.from === 'me' ? 'me' : 'them';
  const replyDeadline = Date.parse(first.at) + POLICY.credit.firstReplyHours * 3_600_000;
  const reply = messages.find(m => m.from !== first.from);
  if (!reply || Date.parse(reply.at) >= replyDeadline) {
    if (room.ended && until < replyDeadline) return earlyEndOutcome(room.endKind);
    return until < replyDeadline
      ? { stage: 'firstReply', status: 'held', deadline: replyDeadline, firstFrom }
      : { stage: 'noReply', status: firstFrom === 'me' ? 'restored' : 'used', firstFrom };
  }
  const mine = messages.filter(m => m.from === 'me').length;
  if (Math.min(mine, messages.length - mine) >= POLICY.credit.turnsRequiredEachSide) return { stage: 'established', status: 'used' };
  return room.ended ? earlyEndOutcome(room.endKind) : { stage: 'conversation', status: 'held' };
}

function earlyEndOutcome(kind: Connection['endKind']): Outcome {
  if (kind === 'me' || kind === 'them') return { stage: 'endedEarly', status: kind === 'me' ? 'used' : 'restored' };
  return { stage: kind === 'review' ? 'review' : 'unknown', status: 'held' };
}

export type TicketStatus = 'available' | 'held' | 'review' | 'used' | 'restored' | 'expired' | 'restoredExpired';

export function ticketStatus(ticket: ConnectionTicket, letters: Letter[], rooms: Connection[], now: Date): TicketStatus {
  let restored = false;
  for (const letter of letters) {
    if (letter.reservedTicketId !== ticket.id) continue;
    if (letter.status === 'connected') {
      const room = rooms.find(item => item.letterId === letter.id);
      const outcome = room ? connectionTicketOutcome(room, now) : undefined;
      if (outcome?.stage === 'review') return 'review';
      const status = outcome?.status ?? 'held';
      if (status !== 'restored') return status;
    } else if (letter.status === 'acceptedWaiting' && +now < Date.parse(letter.expiresAt)) {
      return 'held';
    }
    restored = true;
  }
  if (Date.parse(ticket.expiresAt) <= +now) return restored ? 'restoredExpired' : 'expired';
  return restored ? 'restored' : 'available';
}

export const ticketIsAvailable = (status: TicketStatus) => status === 'available' || status === 'restored';
