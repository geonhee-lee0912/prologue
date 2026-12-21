/**
 * 편지 규칙 — 앱 IA 4.1(두 종류의 소개 중 메인), 5장(편지는 관계를 따라간다)
 *
 * - 후보가 둘이면 이야기 한 줄로 하나를 고른다. 고른 쪽만 열린다
 * - 한 번에 한 통. 지금 편지에 답하기 전엔 다음 편지가 오지 않는다
 * - 72시간 뒤 만료. 넘기거나 만료되면 사진까지 닫힌다
 */
import { POLICY } from '@prologue/shared/policy';
import { untilLabel } from './time';
import { ticketIsAvailable, ticketStatus } from './ticket-wallet';
import type { AppState, Connection, Letter, LetterProfile, LetterStatus, StoryCandidate } from './types';

const AWAITING: readonly LetterStatus[] = ['choosing', 'open', 'profileOpen'];

export function createLetter(args: {
  id: string;
  candidates: StoryCandidate[];
  profiles: Record<string, LetterProfile>;
  sentAt: Date;
}): Letter {
  const { id, candidates, profiles, sentAt } = args;
  const max = POLICY.introduction.maxStoryChoices;
  if (candidates.length < 1 || candidates.length > max) {
    throw new Error(`편지 후보는 1~${max}명이어야 한다`);
  }
  const single = candidates.length === 1;
  return {
    id,
    candidates,
    profiles,
    chosenCandidateId: single ? candidates[0].id : null,
    status: single ? 'open' : 'choosing',
    sentAt: sentAt.toISOString(),
    expiresAt: new Date(sentAt.getTime() + POLICY.introduction.letterExpiryHours * 3_600_000).toISOString(),
  };
}

export function isExpired(letter: Letter, now: Date): boolean {
  return now.getTime() >= new Date(letter.expiresAt).getTime();
}

export function availableConnectionTickets(tickets: AppState['tickets'], letters: Letter[], now: Date, rooms: Connection[] = []) {
  // 무료 연결권부터 쓴다
  return tickets.filter(ticket => ticketIsAvailable(ticketStatus(ticket, letters, rooms, now)))
    .sort((a, b) => Number(a.kind === 'regular') - Number(b.kind === 'regular'));
}

/** 내 답을 기다리는 편지인가 (고르는 중이거나 열렸고, 아직 기한 안) */
export function isAwaitingMyAnswer(letter: Letter, now: Date): boolean {
  return AWAITING.includes(letter.status) && !isExpired(letter, now);
}

/** 상대의 답을 기다리는 편지인가 — 내가 공개를 허락했거나 수락했고, 아직 기한 안 (화면이 켜져 있는 동안 가끔 다시 받는다) */
export function waitsForPartner(letter: Letter, now: Date): boolean {
  return (letter.status === 'sharingRequested' || letter.status === 'acceptedWaiting') && !isLetterClosed(letter, now);
}

/** 닫힌 편지인가 — 넘김·만료는 닫히고, 답을 기다리는 편지는 기한이 지나면 조용히 닫힌다. 연결된 편지는 시간으로 닫히지 않는다 (앱 IA 5장) */
export function isLetterClosed(letter: Letter, now: Date, connectionEnded = false): boolean {
  if (connectionEnded || letter.blockedByMe) return true;
  switch (letter.status) {
    case 'passed':
    case 'partnerDeclined':
    case 'expired':
      return true;
    case 'choosing':
    case 'open':
    case 'sharingRequested':
    case 'profileOpen':
    case 'acceptedWaiting':
      return isExpired(letter, now);
    case 'connected':
      return false;
  }
}

export type LetterCardView = { kind: 'line'; text: string } | { kind: 'card'; text: string; openable: true };

/**
 * 갈피 대화방의 편지 카드 — 닫힌 편지는 다시 열 수 없는 조용한 한 줄로만 남는다 (앱 IA 5장).
 * 기한이 지난 편지는 수락했던 편지여도 "닫힌 편지" — 내가 넘겼다고 말하지 않고, 상대 쪽을 짐작하게 하지 않는다.
 */
export function letterCardView(letter: Letter, now: Date, connectionEnded: boolean): LetterCardView {
  if (connectionEnded || letter.blockedByMe || letter.chatEnded) return { kind: 'line', text: '닫힌 편지' };
  const expiredLine: LetterCardView = { kind: 'line', text: '응답 기한이 지나 이번 소개가 끝났어요.' };
  const card = (text: string): LetterCardView =>
    isLetterClosed(letter, now) ? expiredLine : { kind: 'card', text, openable: true };
  switch (letter.status) {
    case 'passed':
      return { kind: 'line', text: '내가 이번 소개를 넘겼어요.' };
    case 'partnerDeclined':
      return { kind: 'line', text: '상대가 이번 소개를 넘겼어요.' };
    case 'expired':
      return expiredLine;
    case 'choosing':
      return card('두 분 중 누구 이야기를 먼저 들을까요?');
    case 'open':
      return card('갈피가 소개하고 싶은 이유를 읽어보세요');
    case 'sharingRequested':
      return card('상대의 프로필 공개 동의를 기다리고 있어요');
    case 'profileOpen':
      return card('편지가 열려 있어요');
    case 'acceptedWaiting':
      return card('상대분의 답을 기다리는 중이에요');
    case 'connected':
      return card('서로 이야기 나눠 보기로 했어요');
  }
}

/** 갈피 대화방 위에 고정할 편지 — 내 답을 기다리는 편지가 먼저, 없으면 아직 닫히지 않은 상대 답 대기 편지 (앱 IA 3.5) */
export function pinnedLetter(letters: Letter[], now: Date): Letter | null {
  return (
    letters.find((l) => isAwaitingMyAnswer(l, now)) ??
    letters.find((l) => (l.status === 'sharingRequested' || l.status === 'acceptedWaiting') && !isLetterClosed(l, now)) ??
    null
  );
}

/** "10월 17일 토요일까지 열려 있어요" — 사실만 말하고 재촉하지 않는다 (CLAUDE.md 9.1) */
export function expiryLabel(letter: Letter): string {
  return `${untilLabel(new Date(letter.expiresAt))} 열려 있어요`;
}

export function chooseCandidate(letter: Letter, candidateId: string): Letter {
  if (letter.status !== 'choosing') return letter;
  if (!letter.candidates.some((c) => c.id === candidateId)) {
    throw new Error('편지에 없는 후보다');
  }
  return { ...letter, chosenCandidateId: candidateId, status: 'open' };
}

/** 소개 이유에는 선택된 한 사람의 대표 사진 한 장만 담는다. */
export function letterStampPhoto(letter: Letter, now: Date, connectionEnded = false): string | null {
  if (!letter.chosenCandidateId || isLetterClosed(letter, now, connectionEnded)) return null;
  if (letter.status !== 'open' && letter.status !== 'sharingRequested') return null;
  return letter.profiles[letter.chosenCandidateId]?.photoUri ?? null;
}

/** 고른 후보의 편지만 열린다. 고르지 않은 쪽은 어떤 상태에서도 열리지 않는다 — 열리는 상태만 적는다 */
export function revealedProfile(letter: Letter): LetterProfile | null {
  if (letter.blockedByMe) return null;
  switch (letter.status) {
    case 'profileOpen':
    case 'acceptedWaiting':
    case 'connected':
      if (!letter.chosenCandidateId) return null;
      return letter.profiles[letter.chosenCandidateId] ?? null;
    case 'choosing':
    case 'open':
    case 'sharingRequested':
    case 'passed':
    case 'partnerDeclined':
    case 'expired':
      return null;
  }
}

export function connectedFriendProfile(connection: Connection | undefined, letters: Letter[]): LetterProfile | null {
  if (!connection || connection.ended) return null;
  const letter = letters.find(item => item.id === connection.letterId);
  return letter?.status === 'connected' ? revealedProfile(letter) : null;
}

export function consentToShare(letter: Letter, by: 'me' | 'other', now: Date): Letter {
  if (isExpired(letter, now)) return letter;
  if (letter.status === 'open' && by === 'other') {
    return letter.otherAgreedToShare ? letter : { ...letter, otherAgreedToShare: true };
  }
  if (letter.status === 'open' && by === 'me' && !letter.otherAgreedToShare) return { ...letter, status: 'sharingRequested' };
  if ((letter.status === 'open' && by === 'me') || (letter.status === 'sharingRequested' && by === 'other')) {
    return { ...letter, status: 'profileOpen', otherAgreedToShare: true, openedByMe: false };
  }
  return letter;
}

export function acceptLetter(letter: Letter): Letter {
  if (letter.status !== 'profileOpen') return letter;
  return { ...letter, status: 'acceptedWaiting' };
}

export function withdrawSharing(letter: Letter, now: Date): Letter {
  if (letter.status !== 'sharingRequested' || isExpired(letter, now)) return letter;
  return { ...letter, status: 'passed' };
}

export function passLetter(letter: Letter, reason?: string): Letter {
  if (!AWAITING.includes(letter.status)) return letter;
  const trimmed = reason?.trim();
  return { ...letter, status: 'passed', ...(trimmed ? { passReason: trimmed } : {}) };
}

/** 답 없이 기한이 지난 편지와, 상대 답을 기다리다 기한이 지난 편지를 닫는다 */
export function applyExpiry(letters: Letter[], now: Date): Letter[] {
  return letters.map((l) =>
    (AWAITING.includes(l.status) || l.status === 'acceptedWaiting' || l.status === 'sharingRequested') && isExpired(l, now)
      ? { ...l, status: 'expired' as const }
      : l,
  );
}

/** 한 번에 한 통 — 답하지 않은 편지가 있거나 쉬는 중이면 다음 편지를 받지 않는다 */
export function canReceiveNextLetter(letters: Letter[], now: Date, paused: boolean): boolean {
  if (paused) return false;
  return !letters.some((l) => isAwaitingMyAnswer(l, now) || (l.status === 'sharingRequested' && !isExpired(l, now)));
}
