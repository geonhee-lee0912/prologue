import { POLICY } from '@prologue/shared/policy';
import type { ConnectionTicket } from '@prologue/shared';
import type { Connection, Letter } from './types';

export const ticketNames = { free: '무료 연결권', regular: '연결권' } as const;

type Outcome = {
  stage: 'firstGreeting' | 'firstReply' | 'noGreeting' | 'noReply' | 'established' | 'endedEarly' | 'review' | 'unknown';
  status: 'held' | 'used' | 'restored';
  /** 아직 기다리는 기한 */
  deadline?: number;
  /** 첫인사·첫 답장 기한이 지나 결과가 정해진 시각 */
  lapsedAt?: number;
  firstFrom?: 'me' | 'them';
};

/** 연결 1회는 서로 수락한 뒤 첫 메시지에 상대가 기한 안에 첫 답장을 보낸 순간이다 (컨셉 v2 3.4) */
export function connectionTicketOutcome(room: Connection, now: Date): Outcome {
  const start = Date.parse(room.connectedAt ?? '');
  if (!Number.isFinite(start)) return { stage: 'unknown', status: 'held' };
  const until = room.ended ? Math.min(+now, Date.parse(room.endedAt ?? '')) : +now;
  if (!Number.isFinite(until)) return { stage: 'unknown', status: 'held' };
  // 보내는 중·보내지 못한 말은 서버에 없다 — 서버와 같게 판정하려면 세지 않는다 (Codex 리뷰 12-21)
  const messages = room.messages.filter(m => m.from !== 'system' && !m.meetingProposal && !m.sending && !m.failed
    && Date.parse(m.at) >= start && Date.parse(m.at) <= until);
  const greetingDeadline = start + POLICY.credit.firstGreetingHours * 3_600_000;
  const first = messages[0];
  if (!first || Date.parse(first.at) >= greetingDeadline) {
    if (room.ended && until < greetingDeadline) return earlyEndOutcome(room.endKind);
    return until < greetingDeadline
      ? { stage: 'firstGreeting', status: 'held', deadline: greetingDeadline }
      : { stage: 'noGreeting', status: 'used', lapsedAt: greetingDeadline };
  }
  const firstFrom = first.from === 'me' ? 'me' : 'them';
  const replyDeadline = Date.parse(first.at) + POLICY.credit.firstReplyHours * 3_600_000;
  const reply = messages.find(m => m.from !== first.from);
  if (!reply || Date.parse(reply.at) >= replyDeadline) {
    if (room.ended && until < replyDeadline) return earlyEndOutcome(room.endKind);
    return until < replyDeadline
      ? { stage: 'firstReply', status: 'held', deadline: replyDeadline, firstFrom }
      : { stage: 'noReply', status: firstFrom === 'me' ? 'restored' : 'used', lapsedAt: replyDeadline, firstFrom };
  }
  return { stage: 'established', status: 'used' };
}

function earlyEndOutcome(kind: Connection['endKind']): Outcome {
  if (kind === 'me' || kind === 'them') return { stage: 'endedEarly', status: kind === 'me' ? 'used' : 'restored' };
  return { stage: kind === 'review' ? 'review' : 'unknown', status: 'held' };
}

/** 내가 무시한 연결인가 — 상대의 첫 메시지에 기한 안에 답하지 않았거나, 둘 다 첫인사를 하지 않았다 (컨셉 v2 4.2) */
function lapsedByMe(outcome: Outcome) {
  return outcome.stage === 'noGreeting' || (outcome.stage === 'noReply' && outcome.firstFrom === 'them');
}

/**
 * 구독 중이어도 다음 연결 한 번은 연결권이 필요한가 (컨셉 v2 4.3).
 * 연결권 없이 이어진 연결을 내가 무시하면 생기고, 연결권으로 한 번 이어져야 풀린다.
 * 사람에게 붙는 조건이라 구독을 새로 사도 남는다. 연결권으로 이어진 연결의 무시는 그 연결권으로 값을 치렀다.
 */
/** 내가 무시한 연결들의 결과가 정해진 시각 — 연결권 유무와 관계없이 센다 */
export function lapsedByMeTimes(rooms: Connection[], now: Date): number[] {
  return rooms.map(room => connectionTicketOutcome(room, now))
    .filter(outcome => lapsedByMe(outcome) && outcome.lapsedAt !== undefined)
    .map(outcome => outcome.lapsedAt!).sort((a, b) => a - b);
}

/** 무시가 90일 안에 반복됐으면 그 끝 날까지 주 상한을 줄인다 (컨셉 v2 4.3). 줄지 않으면 null */
export function ignoreCapCut(rooms: Connection[], now: Date): { cut: number; until: number } | null {
  const { ignoreWindowDays, ignoreRepeatCount, ignorePenaltyDays, ignoreWeeklyCapCut } = POLICY.conduct;
  const day = 86_400_000;
  const times = lapsedByMeTimes(rooms, now);
  let until = 0;
  for (let i = ignoreRepeatCount - 1; i < times.length; i += 1) {
    if (times[i] - times[i - ignoreRepeatCount + 1] <= ignoreWindowDays * day) until = Math.max(until, times[i] + ignorePenaltyDays * day);
  }
  return +now < until ? { cut: ignoreWeeklyCapCut, until } : null;
}

export function ticketRequiredForNextConnection(letters: Letter[], rooms: Connection[], now: Date): boolean {
  const events: { at: number; owed: boolean }[] = [];
  for (const room of rooms) {
    const letter = letters.find(item => item.id === room.letterId);
    if (letter?.reservedTicketId) {
      // 이어진 시각을 모르면 순서를 정할 수 없어 세지 않는다 (connectionTicketOutcome 의 'unknown' 과 같다)
      const at = Date.parse(room.connectedAt ?? '');
      if (Number.isFinite(at)) events.push({ at, owed: false });
      continue;
    }
    const outcome = connectionTicketOutcome(room, now);
    if (lapsedByMe(outcome) && outcome.lapsedAt !== undefined) events.push({ at: outcome.lapsedAt, owed: true });
  }
  events.sort((a, b) => a.at - b.at);
  return events.at(-1)?.owed ?? false;
}

export type TicketStatus = 'available' | 'held' | 'review' | 'used' | 'restored';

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
  return restored ? 'restored' : 'available';
}

export const ticketIsAvailable = (status: TicketStatus) => status === 'available' || status === 'restored';
