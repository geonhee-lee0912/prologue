import { POLICY } from './policy';

/** 오프라인 예시에만 쓰는 회원 정보. null 나이·성별 조건은 해당 제한을 두지 않았다는 뜻이다. */
export interface LocalIntroductionMember {
  key: string;
  age: number;
  gender: string;
  verified: boolean;
  paused: boolean;
  targetGender: string | null;
  minAge: number | null;
  maxAge: number | null;
  meetingAreas: readonly string[];
  longDistance: string;
  /** 본인이 상대에게 원하는 것과 자신에 대해 알려 준 것을 각각 구조화한 단서. */
  prefers: readonly string[];
  offers: readonly string[];
  blocked: readonly string[];
  introduced: readonly string[];
}

export interface LocalIntroductionCandidate extends LocalIntroductionMember {
  feedbackFit?: string;
  firstMeeting?: string;
}

interface LocalIntroductionPreferences {
  feedback?: readonly string[];
  firstMeeting?: string;
}

/** 편지 준비에 쓸 내부 결과. 회원의 소망·과거 이력·양쪽의 비공개 근거는 담지 않는다. */
export interface LocalIntroductionDecision {
  key: string;
  appliedFeedback?: string;
  appliedFirstMeeting?: string;
}

function overlaps(left: readonly string[], right: readonly string[]): boolean {
  return left.some(value => value.trim() !== '' && right.includes(value));
}

function region(area: string): string {
  return area.trim().split(/\s+/)[0];
}

function ready(member: LocalIntroductionMember): boolean {
  return Boolean(member.key?.trim() && member.gender?.trim())
    && Number.isInteger(member.age) && member.age >= POLICY.account.minAge
    && member.verified === true && member.paused === false
    && ['', '어려워요', '상황에 따라 달라요', '괜찮아요'].includes(member.longDistance)
    && Array.isArray(member.blocked) && Array.isArray(member.introduced)
    && Array.isArray(member.meetingAreas) && Array.isArray(member.prefers) && Array.isArray(member.offers);
}

function accepts(member: LocalIntroductionMember, other: LocalIntroductionMember): boolean {
  return !member.blocked.includes(other.key) && !member.introduced.includes(other.key)
    && (member.targetGender === null || member.targetGender === other.gender)
    && (member.minAge === null || (Number.isInteger(member.minAge) && other.age >= member.minAge))
    && (member.maxAge === null || (Number.isInteger(member.maxAge) && other.age <= member.maxAge));
}

function canMeet(a: LocalIntroductionMember, b: LocalIntroductionMember): boolean {
  if (a.longDistance !== '어려워요' && b.longDistance !== '어려워요') return true;
  return overlaps(a.meetingAreas.map(region), b.meetingAreas.map(region));
}

function feedbackMatch(candidates: readonly LocalIntroductionCandidate[], keys: readonly string[] = []) {
  for (const key of keys) {
    const match = key && candidates.find(candidate => candidate.feedbackFit === key);
    if (match) return match;
  }
}

function shortlist(ordered: LocalIntroductionCandidate[], preference: LocalIntroductionPreferences) {
  const limit = POLICY.introduction.llmCandidateLimit;
  if (ordered.length <= limit) return ordered;

  // 기준선과 각 개인 기준에서 첫 번째로 맞는 사람은 원래 순서대로 남긴다.
  const feedback = feedbackMatch(ordered, preference.feedback);
  const taste = preference.firstMeeting && ordered.find(candidate => candidate.firstMeeting === preference.firstMeeting);
  const reserved = ordered.filter((candidate, index) => index === 0 || candidate === feedback || candidate === taste);
  const others = ordered.filter(candidate => !reserved.includes(candidate));
  return [...reserved, ...others].slice(0, limit);
}

export function selectLocalIntroduction(
  viewer: LocalIntroductionMember,
  candidates: readonly LocalIntroductionCandidate[],
  preference: LocalIntroductionPreferences = {},
): LocalIntroductionDecision | undefined {
  if (!ready(viewer)) return;
  const eligible = candidates.filter(candidate =>
    ready(candidate) && candidate.key !== viewer.key
    && accepts(viewer, candidate) && accepts(candidate, viewer) && canMeet(viewer, candidate)
    && overlaps(viewer.prefers, candidate.offers) && overlaps(candidate.prefers, viewer.offers));

  // 만날 동네가 겹치는 후보부터 검토한다. 같은 우선순위 안에서는 주어진 순서를 지킨다.
  const near: LocalIntroductionCandidate[] = [];
  const others: LocalIntroductionCandidate[] = [];
  for (const candidate of eligible) {
    const group = overlaps(viewer.meetingAreas, candidate.meetingAreas) ? near : others;
    group.push(candidate);
  }
  const comparable = shortlist([...near, ...others], preference);
  const first = comparable[0];
  if (!first) return;

  const baseline = feedbackMatch(comparable, preference.feedback) ?? first;
  const taste = preference.firstMeeting;
  if (taste && baseline.firstMeeting !== taste) {
    const corrected = comparable.find(candidate => candidate.firstMeeting === taste);
    if (corrected) return { key: corrected.key, appliedFirstMeeting: taste };
  }
  return baseline !== first ? { key: baseline.key, appliedFeedback: baseline.feedbackFit } : { key: first.key };
}
