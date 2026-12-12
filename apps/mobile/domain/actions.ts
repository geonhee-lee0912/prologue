/**
 * 상태 전이 — 저장소(state/app-store.ts)가 감싸는 순수 함수.
 * 바뀌는 게 없으면 받은 state 를 그대로 돌려준다 (저장소가 불필요하게 다시 그리지 않도록).
 */
import { POLICY } from '@prologue/shared/policy';
import { scrubForStorage } from '@prologue/shared';
import { firstMeetingMessages, replyToUser } from './galpi-script';
import { isMeetingPending, selectHome } from './home';
import { meetingFeedbackKey, suggestFeedbackCriterion } from './meeting-feedback';
import { acceptLetter, applyExpiry, availableConnectionTickets, chooseCandidate, consentToShare, isLetterClosed, passLetter } from './letters';
import { clockLabel, localDateKey } from './time';
import { ticketRequiredForNextConnection } from './ticket-wallet';
import type { AppState, Connection, GalpiMessage, Keepsake, Letter, Meeting, MeetingDetails, PersonMessage } from './types';

export interface Ctx {
  now: Date;
  newId: () => string;
}

const galpiText = (ctx: Ctx, text: string): GalpiMessage => ({
  id: ctx.newId(),
  kind: 'text',
  from: 'galpi',
  text,
  at: ctx.now.toISOString(),
});

/** 기념품은 종류마다 한 번만 — 여정의 순간에만 생긴다 (IA 3.7) */
function withKeepsake(state: AppState, kind: Keepsake['kind'], ctx: Ctx): Keepsake[] {
  if (state.keepsakes.some((k) => k.kind === kind)) return state.keepsakes;
  return [...state.keepsakes, { id: ctx.newId(), kind, at: ctx.now.toISOString() }];
}

export function beginSession(state: AppState, ctx: Ctx): AppState {
  return {
    ...state,
    previousVisitAt: state.lastVisitAt,
    lastVisitAt: ctx.now.toISOString(),
    letters: applyExpiry(state.letters, ctx.now),
  };
}

export function startFirstRun(state: AppState, ctx: Ctx): AppState {
  if (state.firstRunDone) return state;
  return {
    ...state,
    firstRunDone: true,
    interview: { step: 0, completed: false },
    galpiMessages: [...state.galpiMessages, ...firstMeetingMessages(ctx)],
  };
}

/** 갈피가 물어본 만남 — 그 만남이 아직 이야기를 기다리는 동안만 (이미 들었거나 사흘째부터는 없다) */
export function askedMeeting(state: AppState, now: Date): Meeting | undefined {
  const connectionId = state.askingMeetingFeedback;
  if (connectionId === null || state.connections.some(c => c.id === connectionId && c.ended)) return undefined;
  return state.meetings.filter(m => m.connectionId === connectionId && m.askedAt && isMeetingPending(m, now))
    .sort((a, b) => b.askedAt!.localeCompare(a.askedAt!))[0];
}

type FollowupStage = Extract<GalpiMessage, { kind: 'meetingFollowup' }>['stage'];
function followupCard(ctx: Ctx, meeting: Meeting, stage: FollowupStage, text: string): GalpiMessage {
  return { id: ctx.newId(), kind: 'meetingFollowup', from: 'galpi', at: ctx.now.toISOString(), meetingKey: meetingFeedbackKey(meeting), stage, text };
}

export type MeetingAnswer =
  | { kind: 'attendance'; value: NonNullable<Meeting['attendance']> }
  | { kind: 'feedback'; text: string }
  | { kind: 'skipFeedback' };

const attendanceLabels = { met: '만났어요', notMet: '만나지 못했어요', noShow: '상대가 나오지 않았어요', postponed: '약속을 미뤘어요', declined: '답하지 않을게요' } as const;
const spokenAttendance = new Map<string, NonNullable<Meeting['attendance']>>([
  ...['만났어요', '네만났어요', '응만났어', '잘만났어요', '네'].map(text => [text, 'met'] as const),
  ...['만나지못했어요', '못만났어요', '안만났어요'].map(text => [text, 'notMet'] as const),
  ...['상대가나오지않았어요', '상대가안나왔어요', '안나왔어요', '나오지않았어요'].map(text => [text, 'noShow'] as const),
  ...['약속을미뤘어요', '다음주로미뤘어요', '다음주로미뤘어', '미뤘어요'].map(text => [text, 'postponed'] as const),
]);

export function answerMeetingFollowup(state: AppState, key: string, answer: MeetingAnswer, ctx: Ctx, spokenText?: string): AppState {
  const meeting = state.meetings.find(m => meetingFeedbackKey(m) === key);
  if (!meeting || !meeting.askedAt || !isMeetingPending(meeting, ctx.now) ||
    !state.connections.some(c => c.id === meeting.connectionId && !c.ended)) return state;
  let updated: Meeting;
  let response: GalpiMessage;
  let text: string;
  let keepsakes = state.keepsakes;
  if (answer.kind === 'attendance') {
    if (meeting.attendance) return state;
    updated = { ...meeting, attendance: answer.value };
    text = spokenText ?? attendanceLabels[answer.value];
    response = answer.value === 'met'
      ? followupCard(ctx, meeting, 'reflection', '직접 만나 보니 어땠어요? 편했던 점이나 아쉬웠던 점을 저에게만 들려주세요.')
      : answer.value === 'declined' ? galpiText(ctx, '알겠어요. 이 질문은 여기까지 할게요.')
      // 힘든 순간에는 구독을 권하지 않고 위로만 한다 (컨셉 v2 5.2)
      : answer.value === 'noShow' ? followupCard(ctx, meeting, 'closed', '기다리느라 많이 속상했겠어요. 알려 줘서 고마워요. 다음 소개에 잘 참고할게요.')
      : followupCard(ctx, meeting, 'closed', '알겠어요. 이번 만남 이야기는 여기까지 할게요.');
  } else {
    if (meeting.attendance !== 'met') return state;
    if (answer.kind === 'skipFeedback') {
      text = spokenText ?? '후기는 건너뛸게요';
      updated = { ...meeting, feedbackSkipped: true };
      response = galpiText(ctx, '알겠어요. 이야기해 줘서 고마워요.');
    } else {
      text = scrubForStorage(answer.text.trim()).text;
      if (!text) return state;
      updated = { ...meeting, feedbackGiven: true, suggestedCriterion: suggestFeedbackCriterion(text) };
      keepsakes = withKeepsake(state, 'firstMeeting', ctx);
      response = followupCard(ctx, meeting, 'criterion', '다음에 참고하면 좋을 점을 하나 남길까요?');
    }
  }
  return { ...state, keepsakes, meetings: state.meetings.map(m => m === meeting ? updated : m),
    askingMeetingFeedback: updated.attendance === 'met' && !updated.feedbackGiven && !updated.feedbackSkipped ? updated.connectionId : null,
    galpiMessages: [...state.galpiMessages, { id: ctx.newId(), from: 'me', kind: 'text', at: ctx.now.toISOString(), text }, response] };
}

export function sendToGalpi(state: AppState, text: string, ctx: Ctx, opts: { skipped?: boolean; free?: boolean } = {}): AppState {
  const trimmed = text.trim();
  if (!trimmed) return state;
  const asked = askedMeeting(state, ctx.now);
  if (asked) {
    const key = meetingFeedbackKey(asked);
    const words = trimmed.replace(/[.,!?\s]+/g, '');
    const declined = opts.skipped || ['답하지않을게요', '건너뛸게요', '후기는건너뛸게요', '말하고싶지않아요'].includes(words);
    if (asked.attendance === 'met') {
      return answerMeetingFollowup(state, key, declined ? { kind: 'skipFeedback' } : { kind: 'feedback', text: trimmed }, ctx, trimmed);
    }
    const attendance = declined ? 'declined' : spokenAttendance.get(words);
    if (attendance) return answerMeetingFollowup(state, key, { kind: 'attendance', value: attendance }, ctx, trimmed);
  }
  const mine: GalpiMessage = { id: ctx.newId(), kind: 'text', from: 'me', text: trimmed, at: ctx.now.toISOString() };
  const base: AppState = { ...state, askingMeetingFeedback: null, galpiMessages: [...state.galpiMessages, mine] };
  const result = replyToUser(base, { skipped: opts.skipped ?? false, free: opts.free ?? false }, ctx);
  return {
    ...base,
    interview: result.interview,
    chapters: [...state.chapters, ...result.newChapters],
    galpiMessages: [...base.galpiMessages, ...result.replies],
  };
}

/**
 * 갈피 대화방을 열 때 — 친구 탭과 같은 순위가 대화방의 첫 말을 정한다 (앱 IA 3.2, 3.5).
 * 1순위 일이 만남 다음 날·편지 고민 중·오랜만에 옴일 때만 갈피가 먼저 말을 건넨다.
 * 먼저 건네는 말은 하루 POLICY.galpi.proactiveMessagesPerDay 번까지.
 */
export function openGalpiChat(state: AppState, ctx: Ctx): AppState {
  if (!state.firstRunDone) return state;

  // 물어본 만남이 더는 이야기를 기다리지 않으면(이미 들었거나 사흘째부터) 표시를 지운다
  const base: AppState =
    state.askingMeetingFeedback !== null && !askedMeeting(state, ctx.now)
      ? { ...state, askingMeetingFeedback: null }
      : state;

  const today = localDateKey(ctx.now);
  const used = base.galpiOpeners.date === today ? base.galpiOpeners.count : 0;
  if (used >= POLICY.galpi.proactiveMessagesPerDay) return base;
  const opener = (text: string): Pick<AppState, 'galpiMessages' | 'galpiOpeners'> => ({
    galpiMessages: [...base.galpiMessages, { id: ctx.newId(), kind: 'text', from: 'galpi', text, at: ctx.now.toISOString(), asks: true }],
    galpiOpeners: { date: today, count: used + 1 },
  });

  const { primary } = selectHome(base, ctx.now);
  switch (primary.kind) {
    case 'meetingNextDay': {
      // 만남은 다음 날 한 번만 묻는다. 답이 없어도 다시 묻지 않는다 (갈피 문서 3.6 ③)
      const connectionId = primary.meetingConnectionId;
      if (connectionId === undefined) return base;
      const askedAt = ctx.now.toISOString();
      const meeting = base.meetings.find(m => m.connectionId === connectionId && isMeetingPending(m, ctx.now) && !m.askedAt);
      if (!meeting) return base;
      return {
        ...base,
        galpiMessages: [...base.galpiMessages, followupCard(ctx, meeting, 'attendance', primary.galpiLine)],
        galpiOpeners: { date: today, count: used + 1 },
        askingMeetingFeedback: connectionId,
        meetings: base.meetings.map((m) =>
          m === meeting ? { ...m, askedAt } : m,
        ),
      };
    }
    case 'letterConsidering':
    case 'welcomeBack':
      return { ...base, ...opener(primary.galpiLine) };
    // 친구 탭 카드, 대화방의 편지 카드, 기다리는 인터뷰 질문이 이미 말하고 있다
    case 'mutualAccept':
    case 'letterArrived':
    case 'interviewResume':
    case 'everyday':
      return base;
  }
}

export function markGalpiRead(state: AppState, ctx: Ctx): AppState {
  return { ...state, galpiLastReadAt: ctx.now.toISOString() };
}

export function chooseLetterCandidate(state: AppState, letterId: string, candidateId: string): AppState {
  return {
    ...state,
    letters: state.letters.map((l) => (l.id === letterId ? chooseCandidate(l, candidateId) : l)),
  };
}

export function recordSharingConsent(state: AppState, letterId: string, by: 'me' | 'other', ctx: Ctx): AppState {
  const letter = state.letters.find(l => l.id === letterId);
  if (!letter) return state;
  const updated = consentToShare(letter, by, ctx.now);
  if (updated === letter) return state;
  const letters = state.letters.map(l => l.id === letterId ? updated : l);
  if (updated.status !== 'profileOpen') return { ...state, letters };
  const notice: GalpiMessage = { id: ctx.newId(), from: 'galpi', kind: 'profileShared', letterId, at: ctx.now.toISOString() };
  return { ...state, letters, galpiMessages: [...state.galpiMessages, notice] };
}

/** 연결권 없이 수락할 수 있는가 — 구독 중이고, 무시한 뒤 갚을 연결이 남지 않았을 때 (컨셉 v2 4.3·5.1) */
export function connectsFree(state: Pick<AppState, 'letters' | 'connections'>, member: boolean | undefined, now: Date): boolean {
  return !!member && !ticketRequiredForNextConnection(state.letters, state.connections, now);
}

export function answerLetter(
  state: AppState,
  letterId: string,
  answer: 'accept' | 'pass',
  ctx: Ctx,
  options: { reason?: string; ticketId?: string; member?: boolean } = {},
): AppState {
  const letter = state.letters.find((l) => l.id === letterId);
  if (!letter || isLetterClosed(letter, ctx.now)) return state;

  if (answer === 'accept') {
    const accepted = acceptLetter(letter);
    if (accepted === letter) return state;
    if (!connectsFree(state, options.member, ctx.now)) {
      const ticket = availableConnectionTickets(state.tickets, state.letters, ctx.now, state.connections).find(t => t.id === options.ticketId);
      if (!ticket) return state;
      accepted.reservedTicketId = ticket.id;
    }
    return {
      ...state,
      letters: state.letters.map((l) => (l.id === letterId ? accepted : l)),
      keepsakes: withKeepsake(state, 'firstLetter', ctx),
      galpiMessages: [...state.galpiMessages, galpiText(ctx, '좋아요. 상대분도 좋다고 하면 바로 알려 드릴게요 🙂')],
    };
  }

  const passed = passLetter(letter, options.reason);
  if (passed === letter) return state;
  const thanks = passed.passReason
    ? '말해 줘서 고마워요. 이 말은 서고에만 남아요.'
    : '괜찮아요. 다음 편지를 쓸 때 참고할게요.';
  return {
    ...state,
    letters: state.letters.map((l) => (l.id === letterId ? passed : l)),
    // "넘긴 편지" 한 줄은 대화방의 편지 카드가 바뀌어 남는다 (letterCardView)
    galpiMessages: [...state.galpiMessages, galpiText(ctx, thanks)],
  };
}

/** mock 전용 — 상대도 수락한 것으로 만든다. 백엔드가 붙으면 서버 이벤트로 바뀐다 */
export function simulateMutualAccept(state: AppState, letterId: string, ctx: Ctx): AppState {
  const letter = state.letters.find((l) => l.id === letterId);
  if (!letter || letter.status !== 'acceptedWaiting' || isLetterClosed(letter, ctx.now) || !letter.chosenCandidateId) return state;
  const p = letter.profiles[letter.chosenCandidateId];
  const connection: Connection = {
    id: ctx.newId(),
    connectedAt: ctx.now.toISOString(),
    name: p.name,
    photoUri: p.photoUri,
    letterId,
    ended: false,
    celebrated: false,
    messages: [],
    lastReadAt: null,
  };
  return {
    ...state,
    letters: state.letters.map((l) => (l.id === letterId ? { ...l, status: 'connected' as const } : l)),
    connections: [...state.connections, connection],
    keepsakes: withKeepsake(state, 'firstConnection', ctx),
  };
}

/** 모의 상대의 결정은 실제 응답을 기다리는 편지에만 도착한다. */
export function simulatePartnerDecision(state: AppState, id: string, choice: 'agree' | 'decline' | 'expire', ctx: Ctx): AppState {
  const letter = state.letters.find(l => l.id === id);
  if (!letter || isLetterClosed(letter, ctx.now) || (letter.status !== 'sharingRequested' && letter.status !== 'acceptedWaiting')) return state;
  if (choice === 'agree') return letter.status === 'sharingRequested'
    ? recordSharingConsent(state, id, 'other', ctx) : simulateMutualAccept(state, id, ctx);
  const updated: Letter = choice === 'expire'
    ? { ...letter, status: 'expired', expiresAt: ctx.now.toISOString() }
    // 상대가 넘긴 때를 남긴다 — 편지가 닫힌 때이자 힘든 순간의 시각 (컨셉 v2 3.5·5.2)
    : { ...letter, status: 'partnerDeclined', expiresAt: ctx.now.toISOString() };
  return { ...state, letters: state.letters.map(l => l === letter ? updated : l) };
}

export function markCelebrated(state: AppState, connectionId: string): AppState {
  return {
    ...state,
    connections: state.connections.map((c) => (c.id === connectionId ? { ...c, celebrated: true } : c)),
  };
}

function isPendingProposal(message: PersonMessage | undefined, now: Date) {
  const proposal = message?.meetingProposal;
  return !!proposal && !proposal.status && Date.parse(proposal.when) > now.getTime();
}

export function canAnswerMeeting(message: PersonMessage | undefined, now: Date) {
  return message?.from === 'them' && isPendingProposal(message, now);
}

export function canEditSentMeeting(message: PersonMessage | undefined, now: Date) {
  return message?.from === 'me' && isPendingProposal(message, now);
}

export function confirmedMeeting(meetings: Meeting[], connection: Connection | undefined, proposalId: string | undefined, now: Date) {
  if (!connection || connection.ended || !proposalId) return undefined;
  const proposal = connection.messages.find(m => m.id === proposalId)?.meetingProposal;
  if (proposal?.status !== 'confirmed') return undefined;
  return meetings.find(m => m.connectionId === connection.id && Date.parse(m.date) > +now &&
    (m.proposalId ? m.proposalId === proposalId : m.date === proposal.when && m.place === proposal.place));
}

function closeProposal(message: PersonMessage, status: 'replaced' | 'cancelled' | 'declined'): PersonMessage {
  return message.meetingProposal ? { ...message, meetingProposal: { ...message.meetingProposal, status } } : message;
}

export type MeetingProposalTarget = string | { editPendingId: string };

export function sendToPerson(state: AppState, connectionId: string, text: string, ctx: Ctx, proposal?: MeetingDetails, target?: MeetingProposalTarget): AppState {
  const trimmed = text.trim();
  const connection = state.connections.find(c => c.id === connectionId && !c.ended);
  if (!connection || !trimmed) return state;
  if (proposal && (!(Date.parse(proposal.when) > ctx.now.getTime()) || !proposal.place.trim())) return state;
  const editingSent = typeof target === 'object';
  const replyTo = editingSent ? target.editPendingId : target;
  const original = connection.messages.find(m => m.id === replyTo);
  const changingConfirmed = !!confirmedMeeting(state.meetings, connection, replyTo, ctx.now);
  if (target !== undefined) {
    const allowed = editingSent ? canEditSentMeeting(original, ctx.now) : changingConfirmed || canAnswerMeeting(original, ctx.now);
    if (!proposal || !allowed) return state;
  }
  const revisionOf = changingConfirmed ? replyTo : original?.meetingProposal?.revisionOf;
  if (revisionOf && !confirmedMeeting(state.meetings, connection, revisionOf, ctx.now)) return state;
  if (replyTo && original?.meetingProposal?.when === proposal?.when && original?.meetingProposal?.place === proposal?.place.trim()
    && original?.meetingProposal?.address === proposal?.address) return state;
  const messages = connection.messages.map((m): PersonMessage => {
    if (revisionOf && m.meetingProposal?.revisionOf === revisionOf && !m.meetingProposal.status) return closeProposal(m, 'replaced');
    if (m === original && !changingConfirmed) return closeProposal(m, 'replaced');
    return m;
  });
  messages.push({ id: ctx.newId(), from: 'me', text: trimmed, at: ctx.now.toISOString(),
    ...(proposal ? { meetingProposal: { when: proposal.when, place: proposal.place.trim(), address: proposal.address,
      ...(proposal.venueId ? { venueId: proposal.venueId } : {}), ...(replyTo ? { replyTo } : {}), ...(revisionOf ? { revisionOf } : {}) } } : {}) });
  return {
    ...state,
    connections: state.connections.map(c => c === connection ? { ...c, messages } : c),
  };
}

function meetingAcceptanceText(proposal: MeetingDetails, previous?: Meeting): string {
  if (!previous) return proposal.place + ' 약속이 확정됐어요';

  const before = new Date(previous.date);
  const after = new Date(proposal.when);
  const placeChanged = previous.place !== proposal.place || previous.address !== proposal.address;
  if (placeChanged) return +before === +after ? '약속 장소가 변경됐어요' : '약속 일정과 장소가 변경됐어요';
  if (localDateKey(before) !== localDateKey(after)) return '약속 일정이 변경됐어요';

  const periodChanged = (before.getHours() < 12) !== (after.getHours() < 12);
  const particle = after.getMinutes() === 0 ? '로' : '으로';
  return `약속 시간이 ${clockLabel(before)}에서 ${clockLabel(after, periodChanged)}${particle} 변경됐어요`;
}

export function acceptMeeting(state: AppState, connectionId: string, messageId: string, ctx: Ctx): AppState {
  const connection = state.connections.find(c => c.id === connectionId && !c.ended);
  const message = connection?.messages.find(m => m.id === messageId);
  if (!connection || !message?.meetingProposal || !canAnswerMeeting(message, ctx.now)) return state;
  const proposal = message.meetingProposal;
  const previous = confirmedMeeting(state.meetings, connection, proposal.revisionOf, ctx.now);
  if (proposal.revisionOf && !previous) return state;
  const messages = connection.messages.map((m): PersonMessage => {
    if (m === message) return { ...m, meetingProposal: { ...proposal, status: 'confirmed' } };
    if (m.id === proposal.revisionOf) return closeProposal(m, 'replaced');
    return m;
  });
  messages.push({ id: ctx.newId(), from: 'system', at: ctx.now.toISOString(), text: meetingAcceptanceText(proposal, previous) });
  return {
    ...state,
    connections: state.connections.map(c => c === connection ? { ...c, messages } : c),
    meetings: [...state.meetings.filter(m => m !== previous), { proposalId: message.id, connectionId, date: proposal.when, place: proposal.place, address: proposal.address, venueId: proposal.venueId, feedbackGiven: false }],
  };
}

/** 받은 제안에 '아직은' 이라고 답하는 말. 확정된 약속의 변경안이면 원래 약속을 지킨다는 뜻이 된다. */
export function declineMeetingText(proposal: Pick<NonNullable<PersonMessage['meetingProposal']>, 'revisionOf'>): string {
  return proposal.revisionOf ? '원래 약속대로 만나요' : '조금 더 이야기하고 싶어요';
}

export function declineMeeting(state: AppState, connectionId: string, messageId: string, ctx: Ctx): AppState {
  const connection = state.connections.find(c => c.id === connectionId && !c.ended);
  const message = connection?.messages.find(m => m.id === messageId);
  if (!connection || !message?.meetingProposal || !canAnswerMeeting(message, ctx.now)) return state;
  const messages = connection.messages.map(m => m === message ? closeProposal(m, 'declined') : m);
  messages.push({ id: ctx.newId(), from: 'me', at: ctx.now.toISOString(), text: declineMeetingText(message.meetingProposal) });
  return { ...state, connections: state.connections.map(c => c === connection ? { ...c, messages } : c) };
}

export function cancelMeeting(state: AppState, connectionId: string, proposalId: string, ctx: Ctx): AppState {
  const connection = state.connections.find(c => c.id === connectionId);
  const meeting = confirmedMeeting(state.meetings, connection, proposalId, ctx.now);
  if (!connection || !meeting) return state;
  const messages = connection.messages.map(m => {
    if (m.id === proposalId || (m.meetingProposal?.revisionOf === proposalId && !m.meetingProposal.status)) return closeProposal(m, 'cancelled');
    return m;
  });
  messages.push({ id: ctx.newId(), from: 'system', at: ctx.now.toISOString(), text: meeting.place + ' 약속이 취소됐어요' });
  return { ...state, meetings: state.meetings.filter(m => m !== meeting),
    connections: state.connections.map(c => c === connection ? { ...c, messages } : c) };
}

export function markPersonRead(state: AppState, connectionId: string, ctx: Ctx): AppState {
  return {
    ...state,
    connections: state.connections.map((c) =>
      c.id === connectionId ? { ...c, lastReadAt: ctx.now.toISOString() } : c,
    ),
  };
}

export function upcomingMeetings(meetings: Meeting[], connectionId: string, now: Date) {
  return meetings.filter(m => m.connectionId === connectionId && Date.parse(m.date) > +now)
    .sort((a, b) => Date.parse(a.date) - Date.parse(b.date));
}

export function endConnection(state: AppState, connectionId: string, now = new Date(), endKind: NonNullable<Connection['endKind']> = 'me'): AppState {
  const connection = state.connections.find(c => c.id === connectionId && !c.ended);
  if (!connection) return state;
  const cancelled = new Set(upcomingMeetings(state.meetings, connectionId, now));
  const messages = connection.messages.map(message => {
    const proposal = message.meetingProposal;
    if (proposal && (!proposal.status || (proposal.status === 'confirmed' && Date.parse(proposal.when) > +now))) {
      return closeProposal(message, 'cancelled');
    }
    return message;
  });
  return {
    ...state,
    meetings: state.meetings.filter(m => !cancelled.has(m)),
    connections: state.connections.map(c => c === connection ? { ...c, ended: true, endedAt: now.toISOString(), endKind, messages } : c),
  };
}

/** 태엽 — 보상만 있고 벌은 없다 (하드룰 6) */
export function windUp(state: AppState): AppState {
  return { ...state, windCount: state.windCount + 1 };
}

export function pickTasteCard(state: AppState, cardId: string, picked: 0 | 1): AppState {
  return {
    ...state,
    tasteCards: state.tasteCards.map((c) => (c.id === cardId && c.picked === null ? { ...c, picked } : c)),
  };
}

export function answerLightIntro(
  state: AppState,
  id: string,
  answer: 'accept' | 'pass',
  ctx: Ctx,
  reason?: string,
): AppState {
  if (!state.settings.lightIntroExposure || state.settings.pauseLetters) return state;
  const intro = state.lightIntros.find((i) => i.id === id && i.status === 'new' && Date.parse(i.expiresAt) > ctx.now.getTime());
  if (!intro) return state;
  const trimmed = reason?.trim();
  const next =
    answer === 'accept'
      ? { ...intro, status: 'accepted' as const }
      : { ...intro, status: 'passed' as const, ...(trimmed ? { passReason: trimmed } : {}) };
  return {
    ...state,
    lightIntros: state.lightIntros.map((i) => (i.id === id ? next : i)),
    galpiMessages:
      answer === 'accept'
        ? [...state.galpiMessages, galpiText(ctx, '좋아요. 상대분도 좋다고 하면 알려 드릴게요.')]
        : state.galpiMessages,
  };
}

/** 갈피 빼기 — 그 장은 다시 펼치지 않는다 (갈피 문서 3.6 ①) */
export function removeChapter(state: AppState, chapterId: string): AppState {
  return { ...state, chapters: state.chapters.filter((c) => c.id !== chapterId) };
}

export function setSetting(state: AppState, key: keyof AppState['settings'], value: boolean): AppState {
  return { ...state, settings: { ...state.settings, [key]: value } };
}
