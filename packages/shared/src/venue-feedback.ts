import { scrubForStorage } from './privacy/scrub';

export const VENUE_FEEDBACK_NOTE_MAX_LENGTH = 200;

export const VENUE_FEEDBACK_TAGS = {
  quiet: '대화하기 조용했어요',
  lively: '활기찼어요',
  roomy: '좌석 간격이 넓어요',
  close_seats: '좌석이 가까워요',
  easy_access: '찾기 쉬워요',
  hard_to_find: '찾기 어려워요',
} as const;

export type VenueFeedbackTag = keyof typeof VENUE_FEEDBACK_TAGS;
export const VENUE_FEEDBACK_TAG_PAIRS = [
  ['quiet', 'lively'],
  ['roomy', 'close_seats'],
  ['easy_access', 'hard_to_find'],
] as const;

export interface VenueFeedbackInput {
  tags: VenueFeedbackTag[];
  useForRecommendations: boolean;
  /** 작성자 전용. 생략하면 보존하고 빈 문자열로 명시적으로 지운다. */
  note?: string;
}

/** 내 장소 후기 자리 — 예시 장소에서 만났다고 답한 약속. 상대는 담지 않는다 (약속과 만남 설계 5장) */
export interface OwnVenueVisit {
  appointmentId: string;
  venueId: string;
  visitedAt: string;
}

export interface OwnVenueVisitsDto {
  visits: OwnVenueVisit[];
}

/** 집계 내부 전용. 회원 키·방문 정보는 추천 응답에 넣지 않는다. */
export interface VenueFeedbackContribution extends Pick<VenueFeedbackInput, 'tags' | 'useForRecommendations'> {
  reviewerKey: string;
  venueId: string;
  visitedAt: string;
  appointmentId: string;
}

export interface VenueRecommendationSummary {
  venueId: string;
  tags: VenueFeedbackTag[];
}

export function isVenueFeedbackTag(value: unknown): value is VenueFeedbackTag {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(VENUE_FEEDBACK_TAGS, value);
}

export function normalizeVenueFeedbackNote(note: string): string {
  const masked = scrubForStorage(note.trim()).text;
  // 마스킹한 글이 길어진 경우에도 이모지의 UTF-16 쌍을 잘라서 저장하지 않는다.
  return masked.slice(0, VENUE_FEEDBACK_NOTE_MAX_LENGTH).replace(/[\uD800-\uDBFF]$/, '').trimEnd();
}

export function isVenueFeedbackInput(value: unknown): value is VenueFeedbackInput {
  if (!value || typeof value !== 'object') return false;
  const input = value as Partial<Record<keyof VenueFeedbackInput, unknown>>;
  if (Object.keys(input).some(key => key !== 'tags' && key !== 'useForRecommendations' && key !== 'note')) return false;
  if (typeof input.useForRecommendations !== 'boolean' || !Array.isArray(input.tags)) return false;
  if (input.note !== undefined) {
    if (typeof input.note !== 'string' || input.note.length > VENUE_FEEDBACK_NOTE_MAX_LENGTH) return false;
    if (/[\u0000\uD800-\uDFFF]/u.test(input.note)) return false;
  }
  const tags = input.tags;
  if (!tags.length && (input.useForRecommendations || !input.note?.trim())) return false;
  return tags.length <= VENUE_FEEDBACK_TAG_PAIRS.length
    && tags.every(isVenueFeedbackTag) && new Set(tags).size === tags.length
    && VENUE_FEEDBACK_TAG_PAIRS.every(([a, b]) => !(tags.includes(a) && tags.includes(b)));
}

/** DB·미리보기 모두 항목별로 서로 다른 회원 세 명 이상이 선택한 우세한 응답만 공개한다. */
export function venueSummaryFromCounts(
  venueId: string,
  counts: Readonly<Partial<Record<VenueFeedbackTag, number>>>,
): VenueRecommendationSummary | null {
  const tags: VenueFeedbackTag[] = [];
  for (const [a, b] of VENUE_FEEDBACK_TAG_PAIRS) {
    const first = counts[a] ?? 0;
    const second = counts[b] ?? 0;
    if (first >= 3 && first > second) tags.push(a);
    if (second >= 3 && second > first) tags.push(b);
  }
  return tags.length ? { venueId, tags } : null;
}

/** 검증된 방문의 현재 응답만 받는다. 같은 지점을 여러 번 방문한 사람은 최근 동의 응답 한 건으로 센다. */
export function summarizeVenueFeedback(
  venueId: string,
  rows: readonly VenueFeedbackContribution[],
): VenueRecommendationSummary | null {
  const latest = new Map<string, { visited: number; row: VenueFeedbackContribution }>();
  for (const row of rows) {
    if (row.venueId !== venueId || !row.useForRecommendations || !row.reviewerKey || !row.appointmentId) continue;
    if (!isVenueFeedbackInput({ tags: row.tags, useForRecommendations: row.useForRecommendations })) continue;
    const visited = Date.parse(row.visitedAt);
    if (!Number.isFinite(visited)) continue;
    const previous = latest.get(row.reviewerKey);
    const isNewer = !previous || visited > previous.visited ||
      (visited === previous.visited && row.appointmentId > previous.row.appointmentId);
    if (isNewer) {
      latest.set(row.reviewerKey, { visited, row });
    }
  }
  const counts: Partial<Record<VenueFeedbackTag, number>> = {};
  for (const { row } of latest.values()) {
    for (const tag of row.tags) counts[tag] = (counts[tag] ?? 0) + 1;
  }
  return venueSummaryFromCounts(venueId, counts);
}
