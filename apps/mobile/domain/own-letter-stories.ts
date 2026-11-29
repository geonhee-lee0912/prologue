import { isLetterClosed } from './letters';
import type { AppState, Letter, OwnLetterStory, OwnStoryVersion } from './types';

export const MAX_LETTER_STORY = 300;
export type OwnStoryChange = { kind: 'approve'; text: string } | { kind: 'omit' | 'undo' };

export function canEditOwnLetter(state: Pick<AppState, 'connections'>, letter: Letter, now: Date) {
  return !!letter.chosenCandidateId && !isLetterClosed(letter, now, state.connections.some(room => room.letterId === letter.id && room.ended));
}

/** 상대에게 보여줄 문장만 만든다. 신청 전 초안이나 제외한 문장은 반환하지 않는다. */
export function sharedOwnParagraphs(state: AppState, letterId: string, now: Date) {
  const letter = state.letters.find(item => item.id === letterId);
  if (!letter || !canEditOwnLetter(state, letter, now) || !['profileOpen', 'acceptedWaiting', 'connected'].includes(letter.status)) return [];
  return (state.ownLetterStories?.[letter.id] ?? []).filter(story => story.state === 'approved').map(story => story.text);
}

export function updateOwnStory(state: AppState, letterId: string, storyId: string, change: OwnStoryChange, now: Date, creating = false): AppState {
  const letter = state.letters.find(item => item.id === letterId);
  if (!letter || !canEditOwnLetter(state, letter, now)) return state;
  const list = state.ownLetterStories?.[letterId] ?? [];
  const current = list.find(item => item.id === storyId);
  if (creating ? !!current : !current) return state;
  let next: OwnStoryVersion;
  if (change.kind === 'approve') {
    const text = change.text.trim();
    if (!text || text.length > MAX_LETTER_STORY) return state;
    next = { text, state: 'approved' };
  } else if (change.kind === 'omit') {
    if (!current || current.state === 'omitted') return state;
    next = { text: current.text, state: 'omitted' };
  } else {
    if (!current?.previous) return state;
    next = current.previous;
  }
  if (current?.state === next.state && current.text === next.text) return state;
  const revision: OwnLetterStory = { id: storyId, ...next,
    ...(current && change.kind !== 'undo' && { previous: { text: current.text, state: current.state } }) };
  return { ...state, ownLetterStories: { ...state.ownLetterStories, [letterId]:
    current ? list.map(item => item === current ? revision : item) : [...list, revision] } };
}
