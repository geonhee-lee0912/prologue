import { describe, expect, it } from 'vitest';
import type { VenueFeedbackContribution, VenueFeedbackInput } from '@prologue/shared';
import { SCENARIOS, firstReplyPreview, showMeetingToRecipient } from '../mock/scenarios';
import { acceptMeeting, sendToPerson } from './actions';
import { canReviewVenue, hasServerVisit, previewVenueSummaries, recommendVenues, reviewKey, savePreviewVenueReview } from './venue-reviews';

const now = new Date('2026-11-29T02:00:00Z');
const visit = { ...SCENARIOS.meetingAndLetter(now).meetings[0], attendance: 'met' as const };
const input: VenueFeedbackInput = { tags: ['quiet'], useForRecommendations: false };

describe('약속 장소 후기', () => {
  it('확정된 제안이 선택한 지점 식별자를 보존한다', () => {
    const state = firstReplyPreview(now);
    const ctx = { now, newId: () => 'picked-place' };
    const room = state.connections[0];
    const proposal = { when: '2026-12-01T06:00:00Z', place: '카페', venueId: 'cafe-a' };
    const sent = sendToPerson(state, room.id, '약속 제안', ctx, proposal);
    const mine = sent.connections[0].messages.at(-1)!;
    expect(mine.meetingProposal?.venueId).toBe('cafe-a');
    sent.connections[0].messages = sent.connections[0].messages.map(m => m === mine ? { ...m, from: 'them' } : m);
    expect(acceptMeeting(sent, room.id, mine.id, ctx).meetings.at(-1)?.venueId).toBe('cafe-a');
  });
  it('미성사·연기·미래 약속에는 후기를 받지 않는다', () => {
    for (const attendance of ['notMet', 'postponed', undefined] as const) {
      expect(canReviewVenue({ ...visit, attendance }, now)).toBe(false);
    }
    expect(canReviewVenue({ ...visit, date: '2027-01-01' }, now)).toBe(false);
  });
  it('내 후기를 수정하거나 지우면 동의한 항목만 다시 집계한다', () => {
    const others: VenueFeedbackContribution[] = ['a', 'b'].map(key => ({ ...input,
      reviewerKey: key, appointmentId: key, visitedAt: visit.date, venueId: visit.venueId!, useForRecommendations: true }));
    const get = (own: ReturnType<typeof savePreviewVenueReview>) => previewVenueSummaries([visit.venueId!], [...others, ...Object.values(own)]);
    const mine = savePreviewVenueReview({}, visit, input, now);
    expect(get(mine)).toEqual([]);
    const optedIn = savePreviewVenueReview(mine, visit, { ...input, note: '창가 테이블에서 만났어요', useForRecommendations: true }, now);
    expect(get(optedIn)).toEqual([{ venueId: visit.venueId, tags: ['quiet'] }]);
    expect(get(savePreviewVenueReview(optedIn, visit, input, now))).toEqual([]);
    expect(savePreviewVenueReview(optedIn, visit, null, now)).toEqual({});
  });
  it('태그 없이 작성한 장소 메모는 내 후기에서만 편집하며 연락처는 저장 전에 가린다', () => {
    const key = reviewKey(visit)!;
    const privateInput: VenueFeedbackInput = { tags: [], note: '  창가 자리 문의는 cafe@example.com  ', useForRecommendations: false };
    const saved = savePreviewVenueReview({}, visit, privateInput, now);
    expect(saved[key].note).toBe('창가 자리 문의는 [이메일]');
    expect(previewVenueSummaries([visit.venueId!], Object.values(saved))).toEqual([]);
    const sender = { ...SCENARIOS.meetingAndLetter(now), previewVenueReviews: saved };
    expect(showMeetingToRecipient(sender, now).previewVenueReviews).toEqual({});
    const edited = savePreviewVenueReview(saved, visit, { ...privateInput, note: '입구 오른쪽에 자리가 있어요' }, now);
    expect(edited[key].note).toBe('입구 오른쪽에 자리가 있어요');
    expect(savePreviewVenueReview(edited, visit, null, now)).toEqual({});
  });
  it('기존 앱에서 태그만 바꾸면 메모를 보존하고, 메모를 명시적으로 비우면 지운다', () => {
    const key = reviewKey(visit)!;
    const saved = savePreviewVenueReview({}, visit, { ...input, note: '창가 자리' }, now);
    const tagged = savePreviewVenueReview(saved, visit, { ...input, tags: ['roomy'] }, now);
    expect(tagged[key]).toMatchObject({ tags: ['roomy'], note: '창가 자리' });
    const cleared = savePreviewVenueReview(tagged, visit, { ...input, note: '' }, now);
    expect(cleared[key].tags).toEqual(['quiet']);
    expect(cleared[key].note).toBeUndefined();
  });
  it('후기가 비거나 메모가 제한을 넘으면 기존 입력을 보존한다', () => {
    const saved = savePreviewVenueReview({}, visit, input, now);
    expect(savePreviewVenueReview(saved, visit, { tags: [], note: '  ', useForRecommendations: false }, now)).toBe(saved);
    expect(savePreviewVenueReview(saved, visit, { ...input, note: '가'.repeat(201) }, now)).toBe(saved);
  });
  it('직접 입력한 장소를 동명의 다른 지점 추천에 보태지 않는다', () => {
    const manual = { ...visit, venueId: undefined };
    expect(Object.values(savePreviewVenueReview({}, manual, input, now))).toHaveLength(1);
    expect(savePreviewVenueReview({}, manual, { ...input, useForRecommendations: true }, now)).toEqual({});
  });
  it('선택한 지역·검색 결과 안에서 확인된 내 선호를 우선한다', () => {
    const places = [{ venueId: 'near-a' }, { venueId: 'near-b' }, { venueId: 'unknown' }];
    const picks = recommendVenues(places, [{ venueId: 'far', tags: ['quiet', 'roomy'] },
      { venueId: 'near-a', tags: ['roomy', 'easy_access'] }, { venueId: 'near-b', tags: ['quiet'] }], ['quiet']);
    expect(picks.map(p => p.place.venueId)).toEqual(['near-b', 'near-a']);
    expect(picks[0].matched).toEqual(['quiet']);
  });
});

describe('서버 약속의 장소 후기 자리 (약속과 만남 설계 5장)', () => {
  const base = { connectionId: 'R1', date: '2026-12-20T09:00:00.000Z', feedbackGiven: false, place: '어니언 성수', attendance: 'met' as const };
  it('서버가 이어 준 약속이고 예시 장소에서 만났을 때만 서버에 후기 자리가 있다', () => {
    expect(hasServerVisit({ ...base, reviewAppointmentId: 'A1', venueId: 'onion-seongsu' })).toBe(true);
    expect(hasServerVisit({ ...base, reviewAppointmentId: 'A1' })).toBe(false);
    expect(hasServerVisit({ ...base, venueId: 'onion-seongsu', proposalId: 'm1' })).toBe(false);
  });
});
