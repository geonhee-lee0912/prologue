import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../mock/scenarios';
import { answerLetter, recordSharingConsent, simulateMutualAccept } from './actions';
import { canEditOwnLetter, MAX_LETTER_STORY, sharedOwnParagraphs, updateOwnStory } from './own-letter-stories';
import type { AppState, LetterStatus } from './types';

const now = new Date('2026-11-29T01:00:00Z');
const id = 'L-one';
const story = 'walk';
const sentence = '이번 주말에는 함께 동네 골목을 천천히 걸어 보고 싶어요.';
const ctx = { now, newId: () => 'sample-event' };
const sample = () => SCENARIOS.letterOne(now);
const disclose = (state: AppState) => recordSharingConsent(recordSharingConsent(state, id, 'me', ctx), id, 'other', ctx);
const approve = (state: AppState, text = sentence) => updateOwnStory(state, id, story, { kind: 'approve', text }, now);
const visible = (state: AppState) => sharedOwnParagraphs(state, id, now);

describe('이번 편지에 담을 내 이야기', () => {
  it('대화 원문과 갈피의 제안은 공개하지 않고 확인된 문장도 서로 동의한 뒤에만 담는다', () => {
    const initial = sample();
    expect(visible(disclose(initial))).toEqual([]);
    const approved = approve(initial);
    expect(visible(approved)).toEqual([]);
    expect(visible(recordSharingConsent(approved, id, 'other', ctx))).toEqual([]);
    expect(visible(recordSharingConsent(approved, id, 'me', ctx))).toEqual([]);
    const shared = disclose(approved);
    expect(visible(shared)).toEqual([sentence]);
    expect(shared.letters[0].profiles).toEqual(initial.letters[0].profiles);
    expect(shared.letters[0].profiles[shared.letters[0].chosenCandidateId!].approvedStoryParagraphs).not.toContain(sentence);
  });

  it('공개한 문장을 즉시 수정·제외·복원하고 다른 상대의 편지와 구분한다', () => {
    const original = approve(disclose(sample()));
    const corrected = approve(original, '저녁 산책을 특히 좋아해요.');
    expect(visible(corrected)).toEqual(['저녁 산책을 특히 좋아해요.']);
    expect(visible(updateOwnStory(corrected, id, story, { kind: 'undo' }, now))).toEqual([sentence]);
    const otherId = 'another-letter';
    const active = { ...corrected, letters: [...corrected.letters, { ...corrected.letters[0], id: otherId }] };
    const second = updateOwnStory(active, otherId, 'other-story', { kind: 'approve', text: '주말에는 그림을 그려요.' }, now, true);
    const omitted = updateOwnStory(second, id, story, { kind: 'omit' }, now);
    expect(visible(omitted)).toEqual([]);
    expect(sharedOwnParagraphs(omitted, otherId, now)).toEqual(['주말에는 그림을 그려요.']);
    expect(visible(updateOwnStory(omitted, id, story, { kind: 'undo' }, now))).toEqual(['저녁 산책을 특히 좋아해요.']);
  });

  it('사용자가 원할 때만 문장을 만들고 잘못된 입력이나 중복 생성을 무시한다', () => {
    const state = disclose(sample());
    expect(updateOwnStory(state, id, story, { kind: 'approve', text: sentence }, now, true)).toBe(state);
    expect(updateOwnStory(state, id, 'unknown', { kind: 'approve', text: sentence }, now)).toBe(state);
    expect(approve(state, ' ')).toBe(state);
    expect(approve(state, '가'.repeat(MAX_LETTER_STORY + 1))).toBe(state);
    const fresh = updateOwnStory(state, id, 'direct', { kind: 'approve', text: '  천천히 알아가고 싶어요.  ' }, now, true);
    expect(visible(fresh)).toEqual(['천천히 알아가고 싶어요.']);
    const connection = simulateMutualAccept(answerLetter(state, id, 'accept', ctx, { ticketId: state.tickets[0].id }), id, ctx);
    expect(connection.letters[0].status).toBe('connected');
    expect(visible(connection)).toEqual([]);
  });

  it('직접 들어오거나 예전 경로로 돌아와도 만료·종료·차단된 소개의 정보는 열리지 않는다', () => {
    const original = approve(disclose(sample()));
    const letter = original.letters[0];
    const closed: AppState[] = [
      ...(['passed', 'partnerDeclined', 'expired'] as LetterStatus[]).map(status => ({ ...original, letters: [{ ...letter, status }] })),
      { ...original, letters: [{ ...letter, blockedByMe: true }] },
      { ...original, letters: [{ ...letter, expiresAt: now.toISOString() }] },
    ];
    const connected = simulateMutualAccept(answerLetter(original, id, 'accept', ctx, { ticketId: original.tickets[0].id }), id, ctx);
    closed.push({ ...connected, connections: connected.connections.map(room => ({ ...room, ended: true })) });
    for (const state of closed) {
      expect(canEditOwnLetter(state, state.letters[0], now)).toBe(false);
      expect(visible(state)).toEqual([]);
      expect(updateOwnStory(state, id, story, { kind: 'undo' }, now)).toBe(state);
    }
    expect(sharedOwnParagraphs(original, 'absent', now)).toEqual([]);
    expect(updateOwnStory(original, 'absent', story, { kind: 'approve', text: sentence }, now)).toBe(original);
  });
});
