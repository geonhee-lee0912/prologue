import { endConnection } from './actions';
import { isLetterClosed } from './letters';
import type { AppState } from './types';

type SafetyTarget = { roomId?: string; letterId?: string };

export function hasSafetyReport(receipts: readonly { key: string }[], room: { id: string; letterId: string }) {
  const roomKey = JSON.stringify(['room', room.id]);
  const letterKey = JSON.stringify(['letter', room.letterId]);
  return receipts.some(r => r.key === roomKey || r.key === letterKey);
}

export function findSafetySubject(state: Pick<AppState, 'connections' | 'letters'>, target: SafetyTarget, now: Date) {
  if (!target.roomId && !target.letterId) return null;
  const room = target.roomId ? state.connections.find(c => c.id === target.roomId)
    : state.connections.find(c => c.letterId === target.letterId);
  if (target.roomId && (!room || (target.letterId && target.letterId !== room.letterId))) return null;
  const letter = state.letters.find(l => l.id === (room?.letterId ?? target.letterId));
  if (!room && (!letter?.chosenCandidateId || (!letter.blockedByMe && isLetterClosed(letter, now)))) return null;
  const name = room?.name ?? (letter?.chosenCandidateId && letter.profiles[letter.chosenCandidateId]?.name);
  return name ? { name, room, letter, blocked: !!(room?.blockedByMe || letter?.blockedByMe) } : null;
}

export function blockIntroduction(state: AppState, target: SafetyTarget, now: Date): AppState {
  const subject = findSafetySubject(state, target, now);
  if (!subject || subject.blocked) return state;
  const { room, letter } = subject;
  const linked = room ? endConnection(state, room.id, now, 'review') : state;
  return {
    ...linked,
    connections: linked.connections.map(c => c.id === room?.id ? { ...c, blockedByMe: true, photoUri: null } : c),
    letters: linked.letters.map(l => l === letter ? {
      ...l, blockedByMe: true, status: l.status === 'connected' ? 'connected' : 'passed',
    } : l),
    askingMeetingFeedback: room && linked.askingMeetingFeedback === room.id ? null : linked.askingMeetingFeedback,
  };
}
