import { afterEach, expect, it } from 'vitest';
import { SCENARIOS, showMeetingToRecipient } from '../mock/scenarios';
import { useAppStore } from '../state/app-store';
import { answerMeetingFollowup, beginSession, openGalpiChat, sendToGalpi } from './actions';
import { activeFeedbackCriteria, meetingFeedbackKey, setFeedbackCriterion, useFeedbackCriterion } from './meeting-feedback';
import { addDays } from './time';

const now = new Date(2026, 10, 29, 12);
let sequence = 0;
const context = { now, newId: () => 'feedback-' + ++sequence };
const asked = () => openGalpiChat(SCENARIOS.meetingAndLetter(now), context);
function reviewed() {
  const before = asked();
  const key = meetingFeedbackKey(before.meetings[0]);
  const met = answerMeetingFollowup(before, key, { kind: 'attendance', value: 'met' }, context);
  return { state: answerMeetingFollowup(met, key, { kind: 'feedback', text: '장소가 너무 시끄러웠어요.' }, context), key };
}
afterEach(() => useAppStore.getState().loadScenario('firstRun'));

it.each(['만나지 못했어요', '답하지 않을게요'])('%s 응답으로 질문만 닫고, 예약·연결·상대 대화는 유지한다', text => {
  const before = asked();
  const after = sendToGalpi(before, text, context);
  expect(after.askingMeetingFeedback).toBeNull();
  expect(after.meetings[0].date).toBe(before.meetings[0].date);
  expect(after.meetings[0].feedbackGiven).toBe(false);
  expect(after.connections).toBe(before.connections);
  expect(after.tickets).toBe(before.tickets);
  expect(after.keepsakes).toBe(before.keepsakes);
  expect(after.galpiMessages.some(m => m.kind === 'meetingFollowup' && ['reflection', 'criterion'].includes(m.stage))).toBe(false);
  expect(answerMeetingFollowup(after, meetingFeedbackKey(after.meetings[0]), { kind: 'attendance', value: 'met' }, context)).toBe(after);
  expect(openGalpiChat(after, { ...context, now: addDays(now, 1) }).galpiMessages).toBe(after.galpiMessages);
});

it('만남에 답하지 않고 다른 이야기를 시작하면 소감을 묻지 않는다', () => {
  const before = asked();
  const after = sendToGalpi(before, '오늘은 출근길에 눈이 왔어요.', context);
  expect(after.askingMeetingFeedback).toBeNull();
  expect(after.meetings).toBe(before.meetings);
  expect(after.galpiMessages.slice(before.galpiMessages.length).some(m => m.kind === 'meetingFollowup' || (m.kind === 'text' && m.text.includes('만나셨')))).toBe(false);
});

it('실제로 만났더라도 후기를 건너뛰면 기준을 제안하지 않는다', () => {
  const before = asked();
  const key = meetingFeedbackKey(before.meetings[0]);
  const met = answerMeetingFollowup(before, key, { kind: 'attendance', value: 'met' }, context);
  const skipped = answerMeetingFollowup(met, key, { kind: 'skipFeedback' }, context);
  expect(skipped.meetings[0]).toMatchObject({ attendance: 'met', feedbackGiven: false, feedbackSkipped: true });
  expect(skipped.askingMeetingFeedback).toBeNull();
  expect(skipped.galpiMessages.some(m => m.kind === 'meetingFollowup' && m.stage === 'criterion')).toBe(false);
  expect(setFeedbackCriterion(skipped, key, 'quiet', 'once', now)).toBe(skipped);
});

it('본인이 확인한 기준만 선택한 범위에 쓰고 사용하지 않은 한 번은 기한이 지나도 유지한다', () => {
  const { state, key } = reviewed();
  expect(state.meetings[0].suggestedCriterion).toBe('quiet');
  expect(activeFeedbackCriteria(state, 'venue')).toEqual([]);
  const saved = setFeedbackCriterion(state, key, 'quiet', 'once', now);
  const later = beginSession(sendToGalpi(saved, '반가워요', context), { ...context, now: addDays(now, 30) });
  expect(activeFeedbackCriteria(later, 'introduction')).toEqual([]);
  const [chosen] = activeFeedbackCriteria(later, 'venue');
  expect(chosen.criterion.key).toBe('quiet');
  const used = { ...later, meetings: useFeedbackCriterion(later.meetings, chosen.meeting, 'selected-place') };
  expect(activeFeedbackCriteria(used, 'venue')).toEqual([]);
  expect(useFeedbackCriterion(used.meetings, used.meetings[0], 'again')).toBe(used.meetings);
  const edited = setFeedbackCriterion(used, key, 'listen', 'always', now);
  expect(activeFeedbackCriteria(edited, 'venue')).toEqual([]);
  expect(activeFeedbackCriteria(edited, 'introduction')[0].criterion.key).toBe('listen');
  expect(useFeedbackCriterion(edited.meetings, edited.meetings[0], 'delivered-letter')).toBe(edited.meetings);
  const removed = setFeedbackCriterion(edited, key, null, 'none', now);
  expect(activeFeedbackCriteria(removed, 'introduction')).toEqual([]);
  expect(removed.meetings[0].feedbackCriterion).toMatchObject({ key: null, scope: 'none' });
});

it('상대의 시점에는 내가 답한 만남 여부, 후기, 기준과 후기 작성권한을 전달하지 않는다', () => {
  const { state, key } = reviewed();
  const personal = setFeedbackCriterion(state, key, 'quiet', 'always', now);
  personal.meetings[0] = { ...personal.meetings[0], reviewAppointmentId: 'review-owner-only' };
  const other = showMeetingToRecipient(personal, now);
  expect(other.meetings[0]).toMatchObject({ date: personal.meetings[0].date, feedbackGiven: false });
  expect(other.meetings[0]).not.toHaveProperty('attendance');
  expect(other.meetings[0]).not.toHaveProperty('askedAt');
  expect(other.meetings[0]).not.toHaveProperty('reviewAppointmentId');
  expect(other.meetings[0]).not.toHaveProperty('feedbackCriterion');
  expect(JSON.stringify(other)).not.toContain('장소가 너무 시끄러웠어요.');
  expect(activeFeedbackCriteria(other, 'venue')).toEqual([]);
});

it('같은 장소 제안을 재처리해도 같은 조건의 다음 한 번을 두 번 쓰지 않는다', () => {
  const { state, key } = reviewed();
  const saved = setFeedbackCriterion(state, key, 'quiet', 'once', now);
  useAppStore.setState({ meetings: [saved.meetings[0], { ...saved.meetings[0], date: addDays(now, -4).toISOString() }] });
  useAppStore.getState().useVenueFeedbackCriterion('quiet', 'one-proposal');
  useAppStore.getState().useVenueFeedbackCriterion('quiet', 'one-proposal');
  expect(activeFeedbackCriteria(useAppStore.getState(), 'venue')).toHaveLength(1);
});

it('비공개 후기에서도 민감정보는 마스킹한다', () => {
  const before = asked();
  const key = meetingFeedbackKey(before.meetings[0]);
  const met = answerMeetingFollowup(before, key, { kind: 'attendance', value: 'met' }, context);
  const after = answerMeetingFollowup(met, key, { kind: 'feedback', text: '우울증 이야기를 들어줘서 좋았어요.' }, context);
  expect(JSON.stringify(after.galpiMessages)).not.toContain('우울증');
  expect(JSON.stringify(after.galpiMessages)).toContain('[민감정보:건강]');
  expect(activeFeedbackCriteria(after, 'introduction')).toEqual([]);
});

it('무료 회원도 만남 여부·후기를 남기고 반영을 거절할 수 있다', () => {
  const read = useAppStore.getState;
  read().loadScenario('meetingAndLetter');
  useAppStore.setState({ galpiChatAccess: 'expired', trialEndsAt: null });
  read().openGalpiChat();
  const key = meetingFeedbackKey(read().meetings[0]);
  expect(read().meetings[0].askedAt).toBeDefined();
  read().answerMeetingFollowup(key, { kind: 'attendance', value: 'met' });
  read().answerMeetingFollowup(key, { kind: 'feedback', text: '천천히 들어줘서 좋았어요.' });
  read().saveMeetingFeedbackCriterion(key, 'listen', 'none');
  expect(read().meetings[0].feedbackGiven).toBe(true);
  expect(activeFeedbackCriteria(read(), 'introduction')).toEqual([]);
  expect(read().membershipNoticeShown).toBe(false);
  expect(read().galpiChatAccess).toBe('expired');
});
