/**
 * 사람 대화 결과 판정 — 사람과의 대화 설계 5장. 앱 connectionTicketOutcome(ticket-wallet.ts)과 같은 규칙이다.
 * 기한 "안"은 기한 시각 전까지(정확히 48시간째는 지남). 한 번 정해진 결과는 바뀌지 않는다 (정산 결정 2026-11-29).
 * 결과는 사용자에게 보이지 않는다 — ④ 무시·노쇼와 연결권 정산이 쓴다
 */
import { POLICY } from '@prologue/shared';
import type { Introduction, IntroductionSide } from '@prisma/client';

export type RoomOutcome = 'established' | 'noGreeting' | 'noReply' | 'endedEarly' | 'review';

export type OutcomeFacts = Pick<Introduction, 'connectedAt' | 'firstMessageAt' | 'firstMessageBy' | 'outcome'>;

const HOUR = 3_600_000;

/**
 * 서로 수락한 시각 — 이 기능 전에 연결된 편지는 비어 있어 두 사람의 마지막 답 시각으로 채운다(대화방 목록과 같은 값).
 * 판정 전에 늘 이것으로 채운다 — 비어 있으면 기한을 판정하지 못한다 (Codex 12-21)
 */
export function restoredConnectedAt(intro: Pick<Introduction, 'connectedAt' | 'sentAt'>, sides: Pick<IntroductionSide, 'answeredAt'>[]): Date {
  return intro.connectedAt ?? new Date(Math.max(...sides.map((s) => s.answeredAt?.getTime() ?? intro.sentAt.getTime()), intro.sentAt.getTime()));
}
const greetingDeadline = (connectedAt: Date) => new Date(connectedAt.getTime() + POLICY.credit.firstGreetingHours * HOUR);
const replyDeadline = (firstMessageAt: Date) => new Date(firstMessageAt.getTime() + POLICY.credit.firstReplyHours * HOUR);

/** 시각만으로 정해지는 결과 — 기한이 지났으면 그 기한 시각으로 */
export function lapsedOutcome(facts: OutcomeFacts, now: Date): { outcome: 'noGreeting' | 'noReply'; at: Date } | null {
  if (facts.outcome || !facts.connectedAt) return null;
  const greetBy = greetingDeadline(facts.connectedAt);
  if (!facts.firstMessageAt || facts.firstMessageAt >= greetBy) {
    return now >= greetBy ? { outcome: 'noGreeting', at: greetBy } : null;
  }
  const replyBy = replyDeadline(facts.firstMessageAt);
  return now >= replyBy ? { outcome: 'noReply', at: replyBy } : null;
}

/** 메시지 하나가 저장될 때 남길 것 — 첫 메시지 표시와, 정해졌다면 결과 */
export function outcomeOnSend(facts: OutcomeFacts, senderId: string, now: Date): { firstMessage?: true; outcome?: RoomOutcome; outcomeAt?: Date } {
  const firstMessage = facts.firstMessageAt ? {} : { firstMessage: true as const };
  if (facts.outcome) return firstMessage;
  const after = facts.firstMessageAt ? facts : { ...facts, firstMessageAt: now, firstMessageBy: senderId };
  const lapsed = lapsedOutcome(after, now);
  if (lapsed) return { ...firstMessage, outcome: lapsed.outcome, outcomeAt: lapsed.at };
  if (facts.firstMessageBy && facts.firstMessageBy !== senderId) return { outcome: 'established', outcomeAt: now };
  return firstMessage;
}

/** 결과가 나기 전에 대화가 끝날 때 — 끝낸 사람이 이 대화를 신고했으면 따로 검토 */
export function outcomeOnEnd(facts: OutcomeFacts, enderReported: boolean): 'endedEarly' | 'review' | null {
  if (facts.outcome) return null;
  return enderReported ? 'review' : 'endedEarly';
}
