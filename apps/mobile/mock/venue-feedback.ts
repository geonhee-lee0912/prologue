import type { VenueFeedbackContribution, VenueFeedbackTag } from '@prologue/shared';

// Only the dedicated development preview supplies synthetic reviews.
export function exampleVenueContributions(): VenueFeedbackContribution[] {
  const entries: [string, VenueFeedbackTag[]][] = [
    ['center-coffee-seoulforest', ['quiet', 'roomy']],
    ['onion-seongsu', ['lively', 'easy_access']],
  ];
  return entries.flatMap(([venueId, tags]) => [1, 2, 3].map(index => ({
    venueId, tags, appointmentId: venueId + '-sample-' + index, reviewerKey: 'sample-' + index,
    visitedAt: '2026-10-01T03:00:00Z', useForRecommendations: true,
  })));
}
