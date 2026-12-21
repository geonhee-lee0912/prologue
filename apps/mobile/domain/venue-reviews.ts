import {
  isVenueFeedbackInput, normalizeVenueFeedbackNote, summarizeVenueFeedback, type VenueFeedbackContribution,
  type VenueFeedbackInput, type VenueFeedbackTag, type VenueRecommendationSummary,
} from '@prologue/shared';
import type { Meeting } from './types';

type OwnVenueReview = VenueFeedbackContribution & Pick<VenueFeedbackInput, 'note'>;
export type OwnVenueReviews = Record<string, OwnVenueReview>;

export function reviewKey(meeting: Meeting) {
  return meeting.reviewAppointmentId ?? meeting.proposalId;
}

/** 서버가 이어 준 약속이고 예시 장소에서 만났을 때만 서버에 후기 자리가 있다 — 직접 적은 장소는 후기를 받지 않는다 (약속과 만남 설계 5장) */
export function hasServerVisit(meeting: Meeting) {
  return !!meeting.reviewAppointmentId && !!meeting.venueId;
}

export function canReviewVenue(meeting: Meeting, now: Date) {
  return !!reviewKey(meeting) && !!meeting.place?.trim() &&
    meeting.attendance === 'met' && Date.parse(meeting.date) <= now.getTime();
}

export function savePreviewVenueReview(reviews: OwnVenueReviews, meeting: Meeting, input: VenueFeedbackInput | null, now: Date) {
  const key = reviewKey(meeting);
  if (!key || !canReviewVenue(meeting, now)) return reviews;
  const result = { ...reviews };
  if (input === null) {
    delete result[key];
  } else {
    if (!isVenueFeedbackInput(input) || (input.useForRecommendations && !meeting.venueId)) return reviews;
    const note = input.note === undefined ? reviews[key]?.note : normalizeVenueFeedbackNote(input.note);
    result[key] = { appointmentId: key, reviewerKey: 'preview-self', visitedAt: meeting.date,
      venueId: meeting.venueId ?? '', tags: [...input.tags], useForRecommendations: input.useForRecommendations,
      ...(note ? { note } : {}) };
  }
  return result;
}

export function previewVenueSummaries(ids: string[], records: readonly VenueFeedbackContribution[]) {
  const contributions = records.filter(row => row.useForRecommendations && row.tags.length > 0)
    .map(({ reviewerKey, appointmentId, visitedAt, venueId, tags, useForRecommendations }) =>
      ({ reviewerKey, appointmentId, visitedAt, venueId, tags, useForRecommendations }));
  return ids.flatMap(id => {
    const summary = summarizeVenueFeedback(id, contributions);
    return summary ? [summary] : [];
  });
}

const relevantForFirstMeeting: VenueFeedbackTag[] = ['quiet', 'roomy', 'easy_access'];

export function recommendVenues<T extends { venueId: string }>(places: readonly T[], summaries: readonly VenueRecommendationSummary[], preferences: readonly VenueFeedbackTag[]) {
  return places.flatMap(place => {
    const tags = summaries.find(s => s.venueId === place.venueId)?.tags ?? [];
    const matched = preferences.filter(tag => tags.includes(tag));
    const useful = relevantForFirstMeeting.filter(tag => tags.includes(tag));
    if (!matched.length && !useful.length) return [];
    return [{ place, matched, useful, tags: [...new Set([...matched, ...useful])].slice(0, 2) }];
  }).sort((a, b) => b.matched.length - a.matched.length || b.useful.length - a.useful.length).slice(0, 2);
}
