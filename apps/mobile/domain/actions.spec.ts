import { describe, expect, it } from 'vitest';
import { receivedMeetingPreview, SCENARIOS, showMeetingToRecipient } from '../mock/scenarios';
import {
  answerLetter,
  acceptMeeting,
  cancelMeeting,
  declineMeeting,
  answerLightIntro,
  beginSession,
  type Ctx,
  endConnection,
  openGalpiChat,
  pickTasteCard,
  recordSharingConsent,
  sendToGalpi,
  sendToPerson,
  simulateMutualAccept,
  startFirstRun,
  windUp,
} from './actions';
import { emptyState, profile } from './fixtures';
import { INTERVIEW_QUESTIONS } from './galpi-script';
import { collectHomeEvents, selectHome } from './home';
import { consentToShare, createLetter } from './letters';
import { addDays } from './time';
import type { AppState, GalpiMessage } from './types';

let n = 0;
const ctx = (now = new Date(2026, 9, 11, 9, 0)): Ctx => ({ now, newId: () => `id-${(n += 1)}` });
const lastText = (s: AppState) => {
  const last = s.galpiMessages[s.galpiMessages.length - 1] as GalpiMessage;
  return last.kind === 'text' || last.kind === 'meetingFollowup' ? last.text : null;
};
const withLetter = (): AppState => ({
  ...emptyState(),
  tickets: [{ id: 'own', kind: 'regular' }],
  letters: [
    createLetter({
      id: 'L1',
      sentAt: new Date(2026, 9, 10, 10, 0),
      candidates: [{ id: 'a', storyLine: '주말마다 동네 빵집을 찾아다니는 분' }],
      profiles: { a: profile('민준') },
    }),
  ].map(letter => consentToShare(consentToShare(letter, 'me', ctx().now), 'other', ctx().now)),
});

describe('첫 만남', () => {
  it('인사는 한 번만', () => {
    const s0: AppState = { ...emptyState(), firstRunDone: false, interview: { step: 0, completed: false } };
    const s1 = startFirstRun(s0, ctx());
    expect(s1.firstRunDone).toBe(true);
    expect(s1.galpiMessages.map(m => m.kind)).toEqual(['emoticon', 'text']);
    expect(lastText(s1)).toContain(INTERVIEW_QUESTIONS[0]);
    expect(startFirstRun(s1, ctx())).toBe(s1);
  });
});

describe('갈피에게 말하기', () => {
  it('빈 말은 보내지 않는다', () => {
    const s = emptyState();
    expect(sendToGalpi(s, '   ', ctx())).toBe(s);
  });

  it('인터뷰가 한 단계 나아가고 다음 질문이 온다', () => {
    const s = sendToGalpi({ ...emptyState(), interview: { step: 0, completed: false } }, ' 산책해요 ', ctx());
    expect(s.interview.step).toBe(1);
    expect(s.galpiMessages[0]).toMatchObject({ kind: 'text', from: 'me', text: '산책해요' });
    expect(lastText(s)).toBe(INTERVIEW_QUESTIONS[1]);
  });

  it('네 번째 답에서 첫 장이 꽂힌다', () => {
    const s = sendToGalpi({ ...emptyState(), interview: { step: 3, completed: false } }, '친구랑 웃었어요', ctx());
    expect(s.chapters.map((c) => c.title)).toEqual(['첫 장 — 요즘의 나']);
  });
});

describe('갈피 대화방을 열 때 — 친구 탭과 같은 순위가 첫 말을 정한다', () => {
  const now = new Date(2026, 9, 11, 9, 0);
  const day = (n: number) => ctx(addDays(now, n));
  const MEETING_QUESTION = '어제 민준 님과는 잘 만나셨어요?';
  const FEEDBACK_CONFIRMATION = '다음에 참고하면 좋을 점을 하나 남길까요?';

  it('만남 다음 날이면 만남 이야기를 한 번 묻고, 들은 말은 만남 이야기로 받는다', () => {
    const s0 = SCENARIOS.meetingAndLetter(now);
    const s1 = openGalpiChat(s0, day(0));
    expect(s1.galpiMessages).toHaveLength(s0.galpiMessages.length + 1);
    expect(lastText(s1)).toBe(MEETING_QUESTION);
    expect(s1.askingMeetingFeedback).toBe('c1');
    expect(s1.meetings[0].askedAt).toBe(now.toISOString());
    expect(openGalpiChat(s1, day(0))).toBe(s1);
    expect(collectHomeEvents(s1, now).map((e) => e.kind)).not.toContain('meetingNextDay');
    expect(selectHome(s1, now).primary.kind).toBe('letterArrived');

    const met = sendToGalpi(s1, '만났어요', day(0));
    expect(met.meetings[0].feedbackGiven).toBe(false);
    const s2 = sendToGalpi(met, '대화가 잘 통했어요', day(0));
    expect(s2.meetings[0].feedbackGiven).toBe(true);
    expect(s2.askingMeetingFeedback).toBeNull();
    expect(lastText(s2)).toBe(FEEDBACK_CONFIRMATION);
    expect(s2.meetings[0].feedbackCriterion).toBeUndefined();
    expect(s2.keepsakes.map((k) => k.kind)).toContain('firstMeeting');
    expect(s2.interview).toEqual(s1.interview);
  });

  it('미룬 약속에는 후기나 첫 만남 기념품을 남기지 않는다', () => {
    const asked = openGalpiChat(SCENARIOS.meetingAndLetter(now), day(0));
    const later = sendToGalpi(asked, '다음 주로 미뤘어요', day(0));
    expect(later.meetings[0]).toMatchObject({ attendance: 'postponed', feedbackGiven: false, date: asked.meetings[0].date });
    expect(later.askingMeetingFeedback).toBeNull();
    expect(later.keepsakes).toEqual(asked.keepsakes);
    expect(later.connections).toEqual(asked.connections);
  });

  it('물어본 만남에 답이 없으면 이튿날 다시 묻지 않고, 친구 탭에도 다시 나오지 않는다', () => {
    const asked = openGalpiChat(SCENARIOS.meetingAndLetter(now), day(0));
    expect(openGalpiChat(asked, day(1))).toBe(asked);
    expect(collectHomeEvents(asked, addDays(now, 1)).map((e) => e.kind)).not.toContain('meetingNextDay');
  });

  it('만남 사흘째에는 물어본 표시를 지우고, 새 말은 평소처럼 받는다', () => {
    const asked = openGalpiChat(SCENARIOS.meetingAndLetter(now), day(0));
    const opened = openGalpiChat(asked, day(2));
    expect(opened.askingMeetingFeedback).toBeNull();
    expect(opened.galpiMessages).toBe(asked.galpiMessages);

    const replied = sendToGalpi(asked, '그냥 그랬어요', day(2));
    expect(replied.askingMeetingFeedback).toBeNull();
    expect(replied.galpiMessages).toHaveLength(asked.galpiMessages.length + 2);
    expect(lastText(replied)).not.toBe(FEEDBACK_CONFIRMATION);
    expect(replied.meetings[0].feedbackGiven).toBe(false);
    expect(replied.keepsakes.map((k) => k.kind)).not.toContain('firstMeeting');
  });

  it('편지 고민 중이면 그 말을 한 번 건네고, 같은 날 다시 열면 건네지 않는다', () => {
    const s0 = SCENARIOS.considering(now);
    const s1 = openGalpiChat(s0, day(0));
    expect(s1.galpiMessages).toHaveLength(s0.galpiMessages.length + 1);
    expect(lastText(s1)).toBe('편지를 쓸지 고민 중인 분이 있어요. 지은 님처럼 걷는 걸 좋아하는 분이에요.');
    expect(openGalpiChat(s1, ctx(new Date(2026, 9, 11, 21, 0)))).toBe(s1);
    expect(openGalpiChat(s1, day(1)).galpiOpeners).toEqual({ date: '2026-10-12', count: 1 });
  });

  it('오랜만에 오면 반가운 말을 건넨다', () => {
    const s0: AppState = { ...emptyState(), previousVisitAt: addDays(now, -4).toISOString() };
    expect(lastText(openGalpiChat(s0, day(0)))).toBe('지은 님! 반가워요 ☕');
  });

  it('더 높은 순위의 일이 있으면 낮은 순위의 말을 먼저 건네지 않는다', () => {
    const s0: AppState = { ...SCENARIOS.letterOne(now), considering: { hint: '걷는 걸 좋아하는 분이에요.' } };
    expect(openGalpiChat(s0, day(0))).toBe(s0);
  });

  it.each(['waiting', 'interviewMidway', 'letterOne', 'connected'] as const)('%s 에서는 먼저 건넬 말이 없다', (key) => {
    const s0 = SCENARIOS[key](now);
    expect(openGalpiChat(s0, day(0))).toBe(s0);
  });

  it('첫 만남 전에는 아무것도 하지 않는다', () => {
    const s0 = SCENARIOS.firstRun(now);
    expect(openGalpiChat(s0, day(0))).toBe(s0);
  });
});

describe('프로필 공개 안내', () => {
  it.each(['me', 'other'] as const)('%s가 먼저 동의해도 두 번째 동의 때만 원래 편지로 가는 안내를 덧붙인다', first => {
    const c = ctx();
    const initial = SCENARIOS.letterOne(c.now);
    const id = initial.letters[0].id;
    const second = first === 'me' ? 'other' : 'me';
    const waiting = recordSharingConsent(initial, id, first, c);
    expect(waiting.letters[0].status).not.toBe('profileOpen');
    expect(waiting.galpiMessages).toBe(initial.galpiMessages);
    expect(recordSharingConsent(waiting, id, first, c)).toBe(waiting);

    const shared = recordSharingConsent(waiting, id, second, c);
    expect(shared.letters[0].status).toBe('profileOpen');
    expect(shared.galpiMessages.slice(0, -1)).toEqual(initial.galpiMessages);
    expect(shared.galpiMessages.at(-1)).toMatchObject({ kind: 'profileShared', from: 'galpi', letterId: id });
    expect(shared.galpiMessages.find(m => m.kind === 'letter')).toMatchObject({ letterId: id });
    expect(recordSharingConsent(shared, id, second, c)).toBe(shared);
    expect(recordSharingConsent(shared, id, first, c)).toBe(shared);
    expect(openGalpiChat(shared, c).galpiMessages).toBe(shared.galpiMessages);
  });

  it('기한이 지난 뒤 도착한 동의는 안내를 만들지 않는다', () => {
    const c = ctx();
    const initial = SCENARIOS.letterOne(c.now);
    const letter = initial.letters[0];
    const waiting = recordSharingConsent(initial, letter.id, 'me', c);
    expect(recordSharingConsent(waiting, letter.id, 'other', ctx(new Date(letter.expiresAt)))).toBe(waiting);
  });
});

describe('편지에 답하기', () => {
  it('수락하면 상대 답을 기다리고, 첫 편지 기념품은 한 번만', () => {
    const s = answerLetter(withLetter(), 'L1', 'accept', ctx(), { ticketId: 'own' });
    expect(s.letters[0].status).toBe('acceptedWaiting');
    expect(s.letters[0].reservedTicketId).toBe('own');
    expect(s.keepsakes.filter((k) => k.kind === 'firstLetter')).toHaveLength(1);
    expect(answerLetter(s, 'L1', 'accept', ctx(), { ticketId: 'own' })).toBe(s);
  });

  it('미선택·다른 소개에 예약된 권으로 수락할 수 없다', () => {
    const state = withLetter();
    expect(answerLetter(state, 'L1', 'accept', ctx())).toBe(state);
    const other = { ...state.letters[0], id: 'other', status: 'acceptedWaiting' as const, reservedTicketId: 'own' };
    const held = { ...state, letters: [...state.letters, other] };
    expect(answerLetter(held, 'L1', 'accept', ctx(), { ticketId: 'own' })).toBe(held);
    const released = { ...state, letters: [...state.letters, { ...other, expiresAt: ctx().now.toISOString() }] };
    expect(answerLetter(released, 'L1', 'accept', ctx(), { ticketId: 'own' }).letters[0].reservedTicketId).toBe('own');
  });

  it('멤버십 중에는 연결권 없이 수락하고, 무시한 뒤에는 한 번 연결권이 필요하다 (컨셉 v2 4.3·5.1)', () => {
    const state = { ...withLetter(), tickets: [] };
    const accepted = answerLetter(state, 'L1', 'accept', ctx(), { member: true });
    expect(accepted.letters[0].status).toBe('acceptedWaiting');
    expect(accepted.letters[0].reservedTicketId).toBeUndefined();
    const before = new Date(ctx().now.getTime() - 5 * 86_400_000);
    const ignored = { id: 'old', name: '지난 상대', photoUri: null, letterId: 'old', connectedAt: before.toISOString(),
      ended: false, celebrated: true, lastReadAt: null,
      messages: [{ id: 'hi', from: 'them' as const, text: '안녕하세요', at: before.toISOString() }] };
    const owed = { ...state, connections: [ignored] };
    expect(answerLetter(owed, 'L1', 'accept', ctx(), { member: true })).toBe(owed);
    const paid = { ...owed, tickets: [{ id: 'own', kind: 'regular' as const }] };
    expect(answerLetter(paid, 'L1', 'accept', ctx(), { member: true, ticketId: 'own' }).letters[0].reservedTicketId).toBe('own');
  });

  it('넘기면 고맙다는 말만 더한다 — "넘긴 편지" 한 줄은 편지 카드가 바뀌어 남고, 이유는 서고에만', () => {
    const s0 = withLetter();
    const s = answerLetter(s0, 'L1', 'pass', ctx(), { reason: '분위기가 달라요' });
    expect(s.letters[0]).toMatchObject({ status: 'passed', passReason: '분위기가 달라요' });
    expect(s.galpiMessages).toHaveLength(s0.galpiMessages.length + 1);
    expect(lastText(s)).toBe('말해 줘서 고마워요. 이 말은 서고에만 남아요.');
    expect(JSON.stringify(s.galpiMessages)).not.toContain('분위기가 달라요');
  });

  it('이미 답한 편지에는 다시 답할 수 없다', () => {
    const s1 = answerLetter(withLetter(), 'L1', 'pass', ctx());
    expect(answerLetter(s1, 'L1', 'accept', ctx())).toBe(s1);
  });

  it('상대도 수락하면 연결이 생기고 아직 축하 전이다', () => {
    const s1 = answerLetter(withLetter(), 'L1', 'accept', ctx(), { ticketId: 'own' });
    const s2 = simulateMutualAccept(s1, 'L1', ctx());
    expect(s2.connections[0]).toMatchObject({ name: '민준', letterId: 'L1', celebrated: false, ended: false });
    expect(s2.letters[0].status).toBe('connected');
    expect(s2.keepsakes.map((k) => k.kind)).toContain('firstConnection');
  });
});

describe('그 밖의 전이', () => {
  it('받은 제안만 한 번 확정하고 만남 일정을 남긴다', () => {
    const context = ctx();
    const state = receivedMeetingPreview(context.now);
    const room = state.connections[0];
    const offer = room.messages.at(-1)!;
    const accept = (s: AppState) => acceptMeeting(s, room.id, offer.id, context);
    const agreed = accept(state);
    expect(agreed.connections[0].messages.at(-1)?.text).toBe(`${offer.meetingProposal!.place} 약속이 확정됐어요`);
    expect(agreed.meetings).toEqual([{ proposalId: offer.id, connectionId: room.id, date: offer.meetingProposal!.when, place: offer.meetingProposal!.place, feedbackGiven: false }]);
    expect(accept(agreed)).toBe(agreed);
    const ended = endConnection(state, room.id);
    expect(accept(ended)).toBe(ended);
    expect(acceptMeeting(state, room.id, offer.id, ctx(addDays(context.now, 2)))).toBe(state);
  });

  it('변경 제안 후 이전 카드는 닫히고 작성자는 새 일정을 직접 확정할 수 없다', () => {
    const context = ctx();
    const state = receivedMeetingPreview(context.now);
    const room = state.connections[0];
    const offer = room.messages.at(-1)!;
    const newPlace = { ...offer.meetingProposal!, place: '서울숲 입구' };
    const counter = (s: AppState) => sendToPerson(s, room.id, '변경 제안', context, newPlace, offer.id);
    const updated = counter(state);
    const messages = updated.connections[0].messages;
    expect(messages.at(-2)?.meetingProposal?.status).toBe('replaced');
    expect(messages.at(-1)?.meetingProposal).toMatchObject({ replyTo: offer.id, place: newPlace.place });
    expect(updated.meetings).toHaveLength(0);
    expect(counter(updated)).toBe(updated);
    expect(acceptMeeting(updated, room.id, offer.id, context)).toBe(updated);
    expect(acceptMeeting(updated, room.id, messages.at(-1)!.id, context)).toBe(updated);
  });

  it('보낸 제안을 다시 보내면 받는 사람은 최신 제안만 수락할 수 있다', () => {
    const context = ctx();
    const received = receivedMeetingPreview(context.now);
    const sender = showMeetingToRecipient(received, context.now);
    const room = sender.connections[0];
    const original = room.messages.at(-1)!;
    const edit = { editPendingId: original.id };
    const details = { ...original.meetingProposal!, when: addDays(new Date(original.meetingProposal!.when), 1).toISOString() };
    const revise = (s: AppState) => sendToPerson(s, room.id, '약속 제안 수정', context, details, edit);
    const updated = revise(sender);
    const latest = updated.connections[0].messages.at(-1)!;
    expect(latest.meetingProposal).toMatchObject({ replyTo: original.id, when: details.when });
    expect(updated.connections[0].messages.at(-2)?.meetingProposal?.status).toBe('replaced');
    expect(updated.meetings).toEqual(sender.meetings);
    expect(revise(updated)).toBe(updated);
    expect(revise(received)).toBe(received);
    expect(acceptMeeting(updated, room.id, latest.id, context)).toBe(updated);
    const other = showMeetingToRecipient(updated, context.now);
    expect(acceptMeeting(other, room.id, original.id, context)).toBe(other);
    const agreed = acceptMeeting(other, room.id, latest.id, context);
    expect(agreed.meetings).toHaveLength(1);
    expect(agreed.meetings[0]).toMatchObject({ date: details.when, proposalId: latest.id });
    const alreadyAccepted = showMeetingToRecipient(acceptMeeting(received, room.id, original.id, context), context.now);
    expect(revise(alreadyAccepted)).toBe(alreadyAccepted);
  });

  it('확정 약속에 대해 내가 보낸 변경안도 수정할 수 있고 새로 수락할 때까지 기존 일정이 유지된다', () => {
    const context = ctx();
    const initial = receivedMeetingPreview(context.now);
    const room = initial.connections[0];
    const original = room.messages.at(-1)!;
    const agreed = acceptMeeting(initial, room.id, original.id, context);
    const first = { ...original.meetingProposal!, place: '서울숲 입구' };
    const pending = sendToPerson(agreed, room.id, '변경 제안', context, first, original.id);
    const editPendingId = pending.connections[0].messages.at(-1)!.id;
    const edited = sendToPerson(pending, room.id, '제안 수정', context, { ...first, place: '어니언 성수' }, { editPendingId });
    expect(edited.meetings).toEqual(agreed.meetings);
    const latest = edited.connections[0].messages.at(-1)!;
    expect(latest.meetingProposal?.revisionOf).toBe(original.id);
    const recipient = showMeetingToRecipient(edited, context.now);
    expect(acceptMeeting(recipient, room.id, editPendingId, context)).toBe(recipient);
    expect(acceptMeeting(recipient, room.id, latest.id, context).meetings).toMatchObject([{ place: '어니언 성수', proposalId: latest.id }]);
  });

  it.each([
    [19, 0, '약속 시간이 오후 6시 30분에서 7시로 변경됐어요'],
    [10, 15, '약속 시간이 오후 6시 30분에서 오전 10시 15분으로 변경됐어요'],
  ] as const)('약속 시간을 %i시 %i분으로 변경하면 수락 시 두 시각을 남긴다', (hour, minute, text) => {
    const context = ctx();
    const initial = receivedMeetingPreview(context.now);
    const room = initial.connections[0];
    const offer = room.messages.at(-1)!;
    const confirmed = acceptMeeting(initial, room.id, offer.id, context);
    const when = new Date(confirmed.meetings[0].date);
    when.setHours(hour, minute);
    const sent = sendToPerson(confirmed, room.id, '변경 제안', context, { ...offer.meetingProposal!, when: when.toISOString() }, offer.id);
    const recipient = showMeetingToRecipient(sent, context.now);
    const revision = recipient.connections[0].messages.at(-1)!;
    const accepted = acceptMeeting(recipient, room.id, revision.id, context);
    expect(accepted.connections[0].messages.at(-1)).toMatchObject({ from: 'system', text });
  });

  it('확정 일정은 변경 수락 때 한 번만 교체되며 취소된 약속의 변경안은 효력이 없다', () => {
    const context = ctx();
    const initial = receivedMeetingPreview(context.now);
    const room = initial.connections[0];
    const offer = room.messages.at(-1)!;
    const confirmed = acceptMeeting(initial, room.id, offer.id, context);
    const alternative = { ...offer.meetingProposal!, place: '서울숲 입구' };
    const pending = sendToPerson(confirmed, room.id, '변경 제안', context, alternative, offer.id);
    expect(pending.meetings).toEqual(confirmed.meetings);
    const proposalId = pending.connections[0].messages.at(-1)!.id;
    const received: AppState = { ...pending, connections: pending.connections.map(c => ({ ...c,
      messages: c.messages.map(m => m.id === proposalId ? { ...m, from: 'them' } : m) })) };
    const changed = acceptMeeting(received, room.id, proposalId, context);
    expect(changed.meetings).toHaveLength(1);
    expect(changed.meetings[0]).toMatchObject({ place: alternative.place, proposalId });
    expect(changed.connections[0].messages.at(-1)?.text).toBe('약속 장소가 변경됐어요');
    expect(cancelMeeting(changed, room.id, offer.id, context)).toBe(changed);
    const cancelled = cancelMeeting(received, room.id, offer.id, context);
    expect(cancelled.meetings).toHaveLength(0);
    expect(cancelled.connections[0].messages.filter(m => m.meetingProposal).map(m => m.meetingProposal?.status)).toEqual(['cancelled', 'cancelled']);
    expect(acceptMeeting(cancelled, room.id, proposalId, context)).toBe(cancelled);
    expect(cancelMeeting(cancelled, room.id, offer.id, context)).toBe(cancelled);
  });
  it('받은 제안을 미루면 카드는 닫히고 내 말로 남으며 약속은 생기지 않는다', () => {
    const context = ctx();
    const state = receivedMeetingPreview(context.now);
    const room = state.connections[0];
    const offer = room.messages.at(-1)!;
    const declined = declineMeeting(state, room.id, offer.id, context);
    const messages = declined.connections[0].messages;
    expect(messages.find(m => m.id === offer.id)?.meetingProposal?.status).toBe('declined');
    expect(messages.at(-1)).toMatchObject({ from: 'me', text: '조금 더 이야기하고 싶어요' });
    expect(declined.meetings).toHaveLength(0);
    expect(declineMeeting(declined, room.id, offer.id, context)).toBe(declined);
    expect(acceptMeeting(declined, room.id, offer.id, context)).toBe(declined);
    const sender = showMeetingToRecipient(state, context.now);
    const own = sender.connections[0].messages.at(-1)!;
    expect(declineMeeting(sender, room.id, own.id, context)).toBe(sender);
    const ended = endConnection(state, room.id);
    expect(declineMeeting(ended, room.id, offer.id, context)).toBe(ended);
  });

  it('확정된 약속의 변경안을 미루면 원래 약속이 그대로 남는다', () => {
    const context = ctx();
    const initial = receivedMeetingPreview(context.now);
    const room = initial.connections[0];
    const offer = room.messages.at(-1)!;
    const confirmed = acceptMeeting(initial, room.id, offer.id, context);
    const pending = sendToPerson(confirmed, room.id, '변경 제안', context, { ...offer.meetingProposal!, place: '서울숲 입구' }, offer.id);
    const proposalId = pending.connections[0].messages.at(-1)!.id;
    const received: AppState = { ...pending, connections: pending.connections.map(c => ({ ...c,
      messages: c.messages.map(m => m.id === proposalId ? { ...m, from: 'them' } : m) })) };
    const kept = declineMeeting(received, room.id, proposalId, context);
    expect(kept.meetings).toEqual(confirmed.meetings);
    expect(kept.connections[0].messages.find(m => m.id === offer.id)?.meetingProposal?.status).toBe('confirmed');
    expect(kept.connections[0].messages.find(m => m.id === proposalId)?.meetingProposal?.status).toBe('declined');
    expect(kept.connections[0].messages.at(-1)).toMatchObject({ from: 'me', text: '원래 약속대로 만나요' });
  });

  it('약속 제안은 열린 방의 메시지에만 남고 확정된 만남으로 기록되지 않는다', () => {
    const s = simulateMutualAccept(answerLetter(withLetter(), 'L1', 'accept', ctx(), { ticketId: 'own' }), 'L1', ctx());
    const context = ctx();
    const id = s.connections[0].id;
    const proposal = { when: new Date(+context.now + 86400000).toISOString(), place: '서울숲역 3번 출구' };
    const propose = (state: AppState, p = proposal) => sendToPerson(state, id, '약속 제안', context, p);
    const sent = propose(s);
    expect(sent.connections[0].messages.at(-1)?.meetingProposal).toEqual(proposal);
    expect(sent.meetings).toEqual(s.meetings);
    expect(propose(s, { ...proposal, when: context.now.toISOString() })).toBe(s);
    expect(propose(s, { ...proposal, place: '  ' })).toBe(s);
    expect(propose(endConnection(s, id)).connections[0].messages).toEqual(s.connections[0].messages);
  });
  it('연결을 끝내면 그 연결의 미래 약속만 취소하고 재실행해도 결과가 같다', () => {
    const context = ctx();
    const state = receivedMeetingPreview(context.now);
    const room = state.connections[0];
    const offer = room.messages.at(-1)!;
    const agreed = acceptMeeting(state, room.id, offer.id, context);
    const meeting = agreed.meetings[0];
    const past = { ...meeting, date: addDays(context.now, -1).toISOString() };
    const other = { ...meeting, connectionId: 'other-room' };
    const second = { ...meeting, date: addDays(context.now, 3).toISOString(), proposalId: undefined };
    const ended = endConnection({ ...agreed, meetings: [past, other, meeting, second] }, room.id, context.now);
    expect(ended.meetings).toEqual([past, other]);
    expect(ended.connections[0].ended).toBe(true);
    expect(ended.connections[0].messages.find(m => m.id === offer.id)?.meetingProposal?.status).toBe('cancelled');
    expect(endConnection(ended, room.id, context.now)).toBe(ended);
  });
  it('끝난 대화에는 보낼 수 없다', () => {
    const s1 = simulateMutualAccept(answerLetter(withLetter(), 'L1', 'accept', ctx(), { ticketId: 'own' }), 'L1', ctx());
    const id = s1.connections[0].id;
    const ended = endConnection(s1, id);
    expect(sendToPerson(ended, id, '안녕하세요', ctx()).connections[0].messages).toHaveLength(0);
  });

  it('취향 카드는 한 번만 고른다', () => {
    const s0: AppState = { ...emptyState(), tasteCards: [{ id: 't1', date: '2026-10-11', options: ['서점', '라면'], picked: null }] };
    const s1 = pickTasteCard(s0, 't1', 1);
    expect(pickTasteCard(s1, 't1', 0).tasteCards[0].picked).toBe(1);
  });

  it('가벼운 소개를 넘긴 한마디는 서고에만', () => {
    const s0: AppState = {
      ...emptyState(),
      settings: { lightIntroExposure: true, pauseLetters: false },
      lightIntros: [
        { id: 'li1', name: '현우', photoUri: null, age: 30, area: '합정', oneLine: '혼자 여행', status: 'new', expiresAt: '2026-10-12T00:00:00.000Z' },
      ],
    };
    const s1 = answerLightIntro(s0, 'li1', 'pass', ctx(), '분위기가 달라요');
    expect(s1.lightIntros[0]).toMatchObject({ status: 'passed', passReason: '분위기가 달라요' });
    expect(s1.galpiMessages).toHaveLength(0);
  });

  it.each(['accept', 'pass'] as const)('가벼운 소개의 %s 요청도 현재 동의·쉬기·기한을 확인한다', answer => {
    const context = ctx();
    const open: AppState = { ...emptyState(), settings: { lightIntroExposure: true, pauseLetters: false },
      lightIntros: [{ id: 'test', name: '현우', photoUri: null, age: 30, area: '합정', oneLine: '혼자 여행',
        status: 'new', expiresAt: addDays(context.now, 1).toISOString() }] };
    for (const state of [
      { ...open, settings: { ...open.settings, lightIntroExposure: false } },
      { ...open, settings: { ...open.settings, pauseLetters: true } },
      { ...open, lightIntros: [{ ...open.lightIntros[0], expiresAt: context.now.toISOString() }] },
    ]) {
      expect(answerLightIntro(state, 'test', answer, context)).toBe(state);
    }
  });

  it('태엽은 쌓이기만 한다', () => {
    expect(windUp(windUp(emptyState())).windCount).toBe(2);
  });

  it('새로 열 때 지난 방문을 기억하고 기한 지난 편지를 닫는다', () => {
    const s0: AppState = { ...withLetter(), lastVisitAt: '2026-10-01T00:00:00.000Z' };
    const s1 = beginSession(s0, ctx(new Date(2026, 9, 20, 9, 0)));
    expect(s1.previousVisitAt).toBe('2026-10-01T00:00:00.000Z');
    expect(s1.letters[0].status).toBe('expired');
  });
});
