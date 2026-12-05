import { describe, expect, it } from 'vitest';
import { isVenueFeedbackInput, normalizeVenueFeedbackNote, summarizeVenueFeedback, VENUE_FEEDBACK_NOTE_MAX_LENGTH } from './venue-feedback';
import type { VenueFeedbackContribution } from './venue-feedback';

const venueId = 'example-cafe';
const visit = (reviewerKey: string, changes: Partial<VenueFeedbackContribution> = {}): VenueFeedbackContribution => ({
  venueId, reviewerKey, appointmentId: 'first', visitedAt: '2026-05-01T09:00:00Z',
  tags: ['quiet', 'easy_access'], useForRecommendations: true, ...changes,
});

describe('장소 후기 입력', () => {
  it('추천 사용을 거절한 응답도 저장할 수 있다', () => {
    expect(isVenueFeedbackInput({ tags: ['quiet'], useForRecommendations: false })).toBe(true);
  });

  it('비공개 글만 써도 저장되고, 항목을 골랐다면 글을 지울 수 있다', () => {
    expect(isVenueFeedbackInput({ tags: [], note: '창가에서 이야기하기 편했어요.', useForRecommendations: false })).toBe(true);
    expect(isVenueFeedbackInput({ tags: [], note: '창가 자리 😊', useForRecommendations: false })).toBe(true);
    expect(isVenueFeedbackInput({ tags: ['quiet'], note: '', useForRecommendations: true })).toBe(true);
    expect(isVenueFeedbackInput({ tags: [], note: '가'.repeat(200), useForRecommendations: false })).toBe(true);
  });

  it('저장할 글은 연락처와 민감정보를 가리고 입력 한도를 지킨다', () => {
    expect(normalizeVenueFeedbackNote('  창가 자리, mail@example.test, 우울증  ')).toBe('창가 자리, [이메일], [민감정보:건강]');
    const note = '우울증' + '가'.repeat(190) + '😊';
    const normalized = normalizeVenueFeedbackNote(note);
    expect(normalized.length).toBeLessThanOrEqual(VENUE_FEEDBACK_NOTE_MAX_LENGTH);
    expect(normalized).not.toMatch(/[\uD800-\uDBFF]$/);
  });

  it.each([
    { tags: [], useForRecommendations: true },
    { tags: [], useForRecommendations: true, note: '추천에 쓸 항목이 없어요' },
    { tags: [], useForRecommendations: false, note: '   ' },
    { tags: ['roomy'], useForRecommendations: false, note: '가'.repeat(201) },
    { tags: ['roomy'], useForRecommendations: false, note: '숨은\u0000문자' },
    { tags: [], useForRecommendations: false, note: '\uD83D' },
    { tags: ['roomy'], useForRecommendations: false, note: 2 },
    { tags: ['quiet', 'quiet'], useForRecommendations: true },
    { tags: ['quiet', 'lively'], useForRecommendations: true },
    { tags: ['constructor'], useForRecommendations: true },
    { tags: ['quiet'], useForRecommendations: 'yes' },
    { tags: ['quiet'] },
    { tags: ['quiet'], useForRecommendations: true, notes: 'example' },
    { tags: ['quiet'], useForRecommendations: true, venueId: 'elsewhere' },
    { tags: ['quiet'], useForRecommendations: true, reviewerKey: 'someone-else' },
    null,
  ])('빈 후기, 잘못된 글·선택지·동의와 등록 경로 밖의 필드를 거절한다', input => {
    expect(isVenueFeedbackInput(input)).toBe(false);
  });
});

describe('장소 추천 집계', () => {
  it('지점별·항목별로 세 사람이 동의해야 공개하고 응답자의 정보는 빼낸다', () => {
    const rows = [visit('a'), visit('b'), visit('c', { tags: ['quiet'] }),
      visit('d', { venueId: 'another-branch' }), visit('e', { useForRecommendations: false })];
    expect(summarizeVenueFeedback(venueId, rows)).toEqual({ venueId, tags: ['quiet'] });
    expect(summarizeVenueFeedback(venueId, rows.filter(row => row.reviewerKey !== 'a'))).toBeNull();
  });

  it('반복 방문은 최근 동의 응답만 세며 순서와 동률은 결과를 바꾸지 않는다', () => {
    const rows = [visit('a'), visit('b'), visit('c'), visit('a', {
      appointmentId: 'next', tags: ['lively'], visitedAt: '2026-05-02T09:00:00Z',
    }), visit('a', { appointmentId: 'older-copy' })];
    expect(summarizeVenueFeedback(venueId, rows)).toBeNull();
    expect(summarizeVenueFeedback(venueId, rows.reverse())).toBeNull();
    expect(summarizeVenueFeedback(venueId, [visit('a'), visit('a'), visit('a')])).toBeNull();
  });

  it('서로 반대되는 의견이 동수면 표시하지 않는다', () => {
    const rows = ['a', 'b', 'c'].map(key => visit(key, { tags: ['quiet'] }));
    rows.push(...['d', 'e', 'f'].map(key => visit(key, { tags: ['lively'] })));
    expect(summarizeVenueFeedback(venueId, rows)).toBeNull();
  });
});
