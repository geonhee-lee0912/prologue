import { afterEach, expect, it, vi } from 'vitest';
import { useAppStore } from '../state/app-store';
import { nextPreviewLetter, SCENARIOS } from '../mock/scenarios';
import { LETTER_TASTE_EXAMPLE, LETTER_TASTE_PREVIEW_REPLY, correctedLetterTaste, editableTasteReason, firstMeetingPreference } from './letter-taste';
import { loadNextTastePreview } from '../mock/next-taste-preview';
import { emptyProfile } from './signup-profile';
import { addDays } from './time';
import type { AppState, Meeting } from './types';

const now = new Date(2026, 10, 29, 12);
const store = useAppStore.getState;
afterEach(() => { vi.useRealTimers(); store().loadScenario('firstRun'); });

it('체험 뒤에도 직접 저장한 취향만 기억하고 공개 동의·답·연결권·자유 대화 초안을 보존한다', () => {
  store().loadScenario('letterOne');
  useAppStore.setState({ galpiChatAccess: 'expired', galpiDraft: '나중에 보낼 말' });
  const before = store();
  expect(before.saveLetterTaste('L-one', '  ')).toBe(false);
  expect(before.saveLetterTaste('L-one', LETTER_TASTE_EXAMPLE)).toBe(true);
  expect(store().privateLetterTaste?.corrections).toEqual([{ letterId: 'L-one', text: LETTER_TASTE_EXAMPLE }]);
  for (const field of ['letters', 'galpiMessages', 'connections', 'tickets', 'me', 'trialEndsAt', 'galpiChatAccess', 'galpiDraft', 'membershipNoticeShown'] as const) {
    expect(store()[field]).toBe(before[field]);
  }
  expect(store().saveLetterTaste('L-one', '다시 적은 기준')).toBe(true);
  expect(store().privateLetterTaste?.corrections).toEqual([{ letterId: 'L-one', text: '다시 적은 기준' }]);
  expect(store().saveLetterTaste('L-one', '우울증 이야기도 나누고 싶어요')).toBe(true);
  expect(store().privateLetterTaste?.corrections[0].text).not.toContain('우울증');
  store().loadScenario('connected');
  expect(store().privateLetterTaste?.corrections).toEqual([]);
});

it('선택 전·만료·차단·연결 종료 상태에서는 소개 이유를 보여주거나 고쳐 저장할 수 없다', () => {
  const state = SCENARIOS.letterTwo(now);
  const initial = state.letters[0];
  for (const letter of [initial, { ...initial, chosenCandidateId: 'b', status: 'open' as const, expiresAt: now.toISOString() },
    { ...initial, chosenCandidateId: 'b', blockedByMe: true }]) {
    expect(editableTasteReason(letter, false, now)).toBeUndefined();
    expect(correctedLetterTaste({ ...state, letters: [letter] }, letter.id, LETTER_TASTE_EXAMPLE, now)).toBeUndefined();
  }
  expect(editableTasteReason({ ...initial, status: 'connected', chosenCandidateId: 'b' }, true, now)).toBeUndefined();
});

function nextWithCorrection(text: string) {
  // 같은 주에 두 번째 편지를 받으려면 구독이어야 한다 — 무료는 주 1통 (에이전트 설계 2장)
  const state = SCENARIOS.letterOne(addDays(now, -1));
  const [letter] = state.letters;
  const privateLetterTaste = correctedLetterTaste(state, letter.id, text, now);
  return nextPreviewLetter({ ...state, privateLetterTaste, letters: [{ ...letter, status: 'passed' }] }, now, true)!;
}

it('실제 선택에 쓰인 기준만 다음 편지의 수신자 전용 설명에 연결한다', () => {
  const result = nextWithCorrection(LETTER_TASTE_EXAMPLE);
  const next = result.letters!.at(-1)!;
  expect(result.privateLetterTaste?.appliedTo[next.id]).toContain('조용히 이야기');
  expect(next.candidates[0].introductionReason).toContain('손님이 뜸한 시간');
  expect(JSON.stringify([result.letters, result.galpiMessages])).not.toContain(LETTER_TASTE_EXAMPLE);
  expect(result.privateLetterTaste?.appliedTo['L-one']).toBeUndefined();
  for (const different of ['조용히 이야기하는 게 싫어요', '운동이 취미예요']) {
    expect(nextWithCorrection(different).privateLetterTaste?.appliedTo).toBeUndefined();
  }
});

it('일상에서 걷는 습관과 첫 만남에서 원하는 방식을 구분한다', () => {
  expect(firstMeetingPreference(LETTER_TASTE_PREVIEW_REPLY)).toBe('quietConversation');
  expect(firstMeetingPreference('소개팅에서는 조용한 곳에서 천천히 대화를 나누고 싶어요.')).toBe('quietConversation');
  expect(firstMeetingPreference('첫 만남에는 함께 산책하고 싶어요.')).toBe('walkTogether');
  for (const text of ['조용한 카페였어요', '첫 만남에는 조용히 얘기하고 싶지 않아요', '저는 산책이 취미예요',
    '조용히 이야기하는 게 좋아요?', '친구는 조용히 얘기하고 싶어요', '회의할 때는, 조용히 이야기하는 게 좋아요.',
    '조용히 이야기하는 게 좋아요. 그런데 잘 모르겠어요.']) {
    expect(firstMeetingPreference(text)).toBeUndefined();
  }
});

it('도윤 편지를 닫고 다음 소개를 받으면 정정 여부에 따라 같은 생활권에서 실제 다른 사람의 엽서가 온다', () => {
  const ordinaryId = loadNextTastePreview(false)!;
  const ordinary = store().letters[1];
  expect(ordinary.profiles[ordinary.chosenCandidateId!].name).toBe('서준');
  expect(store().privateLetterTaste?.appliedTo).toEqual({});
  const changedId = loadNextTastePreview(true)!;
  expect(changedId).not.toBe(ordinaryId);
  const [old, next] = store().letters;
  expect(old.status).toBe('passed');
  expect(next.profiles[next.chosenCandidateId!].name).toBe('민준');
  expect(next.candidates[0].introductionReason?.split('\n\n')).toHaveLength(3);
  expect(store().privateLetterTaste?.appliedTo[changedId]).toContain('조용히 이야기');
  expect(store().introductionRequest).toBeNull();
  expect(JSON.stringify([next, store().galpiMessages])).not.toContain(LETTER_TASTE_PREVIEW_REPLY);
  expect(JSON.stringify(next)).not.toContain(store().privateLetterTaste!.appliedTo[changedId]);
});

it('저장된 취향의 예시 후보가 필수 나이 기준 밖이면 다른 후보에게 그 취향을 표시하지 않는다', () => {
  const state = SCENARIOS.waiting(now);
  const ready = { ...state, privateLetterTaste: { corrections: [{ letterId: 'previous', text: LETTER_TASTE_EXAMPLE }], appliedTo: {} } };
  const result = nextPreviewLetter(ready, now, false, { ...emptyProfile, anyAge: false, minAge: '33', maxAge: '35' })!;
  expect(result.letters!.at(-1)?.chosenCandidateId).toBe('b');
  expect(result.privateLetterTaste).toBeUndefined();
  expect(ready.privateLetterTaste.appliedTo).toEqual({});
});

it('첫 소개 준비에서 자동 도착한 편지로 시작해도 같은 전달 규칙을 따른다', () => {
  const receiveNext = (corrected: boolean) => {
    vi.useFakeTimers();
    vi.setSystemTime(now);
    store().loadScenario('firstIntroReady');
    store().deliverRequestedIntroduction(store().introductionRequest!.id);
    const first = store().letters[0];
    expect(first.candidates[0].introductionReason?.split('\n\n')).toHaveLength(3);
    if (corrected) expect(store().saveLetterTaste(first.id, LETTER_TASTE_PREVIEW_REPLY)).toBe(true);
    store().answerLetter(first.id, 'pass');
    vi.setSystemTime(addDays(now, 1)); // 편지는 하루 1통
    expect(store().requestNextIntroduction()).toBe(true);
    const request = store().introductionRequest!;
    store().deliverRequestedIntroduction(request.id);
    store().deliverRequestedIntroduction(request.id);
    expect(store().letters).toHaveLength(2);
    return store().letters[1];
  };
  const ordinary = receiveNext(false);
  const corrected = receiveNext(true);
  expect(ordinary.id).not.toBe(corrected.id);
  expect(store().privateLetterTaste?.appliedTo[corrected.id]).toContain('조용히 이야기');
});

it('후보 선택에 쓰인 만남 기준 한 번만 소모하고 전달이 보류되면 그대로 둔다', () => {
  const state = SCENARIOS.waiting(now);
  const meeting: Meeting = { connectionId: 'meeting', date: addDays(now, -1).toISOString(), attendance: 'met', feedbackGiven: true,
    feedbackCriterion: { key: 'listen', scope: 'once', editedAt: now.toISOString() } };
  const ready: AppState = { ...state, meetings: [meeting] };
  const result = nextPreviewLetter(ready, now, false)!;
  const next = result.letters!.at(-1)!;
  expect(next.chosenCandidateId).toBe('b');
  expect(result.meetings?.[0].feedbackCriterion).toMatchObject({ key: 'listen', usedFor: next.id });
  expect(nextPreviewLetter({ ...ready, settings: { ...state.settings, pauseLetters: true } }, now, false)).toBeUndefined();
  expect(meeting.feedbackCriterion).not.toHaveProperty('usedFor');
});

it('우연히 같은 후보만 남거나 다른 기준이 후보를 바꾼 경우 다음 한 번 기준을 소모하지 않는다', () => {
  const state = SCENARIOS.letterOne(addDays(now, -1));
  const closed = { ...state, letters: state.letters.map(l => ({ ...l, status: 'passed' as const })) };
  const privateLetterTaste = correctedLetterTaste(state, state.letters[0].id, LETTER_TASTE_PREVIEW_REPLY, now);
  const meeting: Meeting = { connectionId: 'met', date: addDays(now, -1).toISOString(), attendance: 'met', feedbackGiven: true,
    feedbackCriterion: { key: 'walk', scope: 'once', editedAt: now.toISOString() } };
  const ready = { ...closed, privateLetterTaste, meetings: [meeting] };
  const changed = nextPreviewLetter(ready, now, true)!;
  expect(changed.letters?.at(-1)?.chosenCandidateId).toBe('a');
  expect(changed.meetings).toBeUndefined();
  const single = nextPreviewLetter(ready, now, true, { ...emptyProfile, minAge: '31', maxAge: '31' })!;
  expect(single.letters?.at(-1)?.chosenCandidateId).toBe('a');
  expect(single.privateLetterTaste).toBeUndefined();
  expect(single.meetings).toBeUndefined();
  expect(nextPreviewLetter(ready, now, true, { ...emptyProfile, targetGender: '여성' })).toBeUndefined();
});
