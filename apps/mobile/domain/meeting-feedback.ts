import type { AppState, Meeting } from './types';

export const FEEDBACK_CRITERIA = {
  walk: { target: 'introduction', text: '함께 산책하는 걸 좋아하는 분' },
  listen: { target: 'introduction', text: '내 이야기를 천천히 들어주는 분' },
  quiet: { target: 'venue', text: '조용히 이야기할 수 있는 곳' },
  roomy: { target: 'venue', text: '좌석 사이가 넓은 곳' },
  easy_access: { target: 'venue', text: '찾아가기 쉬운 곳' },
} as const;

export type FeedbackKey = keyof typeof FEEDBACK_CRITERIA;
export type FeedbackScope = 'once' | 'always' | 'none';
export type FeedbackCriterion =
  | { key: FeedbackKey; scope: 'once' | 'always'; editedAt: string; usedFor?: string }
  | { key: null; scope: 'none'; editedAt: string };

export const FEEDBACK_SCOPE_LABELS: Record<FeedbackScope, string> = {
  once: '다음 한 번만',
  always: '계속 기억하기',
  none: '반영 안 함',
};

export function meetingFeedbackKey(meeting: Meeting) {
  return JSON.stringify([meeting.connectionId, meeting.date, meeting.proposalId ?? '']);
}

/** 원문은 갈피 대화에만 두고 추천에는 본인이 확인한 구조화 기준 하나만 쓴다. */
export function suggestFeedbackCriterion(text: string): FeedbackKey | undefined {
  if (/조용|소음|시끄/.test(text)) return 'quiet';
  if (/좌석|자리 간격|자리 사이/.test(text)) return 'roomy';
  if (/찾기|찾아가|찾기가|길을 헤/.test(text)) return 'easy_access';
  if (/산책|걸으|걸어/.test(text)) return 'walk';
  if (/듣|들어주|경청|대화/.test(text)) return 'listen';
}

export function activeFeedbackCriteria(state: Pick<AppState, 'meetings'>, target: 'venue' | 'introduction') {
  return state.meetings.flatMap(meeting => {
    const criterion = meeting.feedbackCriterion;
    if (meeting.attendance !== 'met' || !meeting.feedbackGiven || !criterion || criterion.scope === 'none'
      || (criterion.scope === 'once' && criterion.usedFor) || FEEDBACK_CRITERIA[criterion.key].target !== target) return [];
    return [{ meeting, criterion }];
  }).sort((a, b) => b.criterion.editedAt.localeCompare(a.criterion.editedAt));
}

export function setFeedbackCriterion(state: AppState, meetingKey: string, key: FeedbackKey | null, scope: FeedbackScope, now: Date): AppState {
  const meeting = state.meetings.find(m => meetingFeedbackKey(m) === meetingKey);
  if (!meeting || meeting.attendance !== 'met' || !meeting.feedbackGiven || !Object.prototype.hasOwnProperty.call(FEEDBACK_SCOPE_LABELS, scope)) return state;
  const editedAt = now.toISOString();
  let feedbackCriterion: FeedbackCriterion;
  if (scope === 'none') feedbackCriterion = { key: null, scope, editedAt };
  else {
    if (!key || !Object.prototype.hasOwnProperty.call(FEEDBACK_CRITERIA, key)) return state;
    feedbackCriterion = { key, scope, editedAt };
  }
  if (meeting.feedbackCriterion?.key === feedbackCriterion.key && meeting.feedbackCriterion.scope === scope) return state;
  return { ...state, meetings: state.meetings.map(m => m === meeting ? { ...m, feedbackCriterion } : m) };
}

/** 후보를 실제 사용한 시점의 상태에서 호출한다. 대화 열람·후보 탐색은 소모하지 않는다. */
export function useFeedbackCriterion(meetings: Meeting[], meeting: Meeting, suggestionId: string): Meeting[] {
  const criterion = meeting.feedbackCriterion;
  if (!suggestionId || !meetings.includes(meeting) || meeting.attendance !== 'met' || !meeting.feedbackGiven
      || criterion?.scope !== 'once' || criterion.usedFor) return meetings;
  return meetings.map(m => m === meeting ? { ...m, feedbackCriterion: { ...criterion, usedFor: suggestionId } } : m);
}
