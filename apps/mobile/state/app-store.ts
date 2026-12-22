/**
 * 앱 상태 저장소 — mock 단계. domain/actions.ts 의 순수 함수를 감싼다.
 * 백엔드가 붙으면 서버 상태(react-query)와 나뉜다.
 */
import { POLICY } from '@prologue/shared/policy';
import { create } from 'zustand';
import * as A from '../domain/actions';
import { pinnedLetter, withdrawSharing } from '../domain/letters';
import { criteriaFrom, remainingIntroductions, savedCriteria, type IntroductionCriteria, type IntroductionRequest } from '../domain/introduction-criteria';
import { validAgeRange } from '../domain/signup-profile';
import { readVisibleGalpiMessages, withRestoredGalpiRead } from '../domain/galpi-read';
import { mergeServerMessages, type GalpiFailure, type GalpiServerResult } from '../domain/galpi-sync';
import { decideMockNoShowAppeal, introductionsPausedForNoShow, submitNoShowAppeal } from '../domain/no-show';
import { answerOffer, canPitch, trialOfferAfterLetter } from '../domain/subscription-pitch';
import { dismissFadeCheck, fadeCheckDue } from '../domain/conversation-end';
import { passHelpDue, waitingNoteDue, waitRewardDue } from '../domain/letter-wait';
import { gathering, LAUNCH_OPENED_NOTE, LAUNCH_READY_NOTE, launchProgressNote } from '../domain/launch';
import { activeFeedbackCriteria, setFeedbackCriterion, useFeedbackCriterion, type FeedbackKey, type FeedbackScope } from '../domain/meeting-feedback';
import { updateOwnStory, type OwnStoryChange } from '../domain/own-letter-stories';
import { mergeServerLetter, mergeServerLetters } from '../domain/letters-server';
import { withRestoredRoomReads } from '../domain/room-read';
import { addPendingMessage, appendServerMessages, failPendingMessage, mergeServerRoom, mergeServerRooms, withoutConnection, withServerAttendance, withServerAppointments, withServerVisits } from '../domain/rooms-server';
import { correctedLetterTaste } from '../domain/letter-taste';
import type { AppState, Meeting, MeetingDetails } from '../domain/types';
import { activityLine, introductionFacts, isBasicProfileComplete, letterDetails, religionOptions, type SignupProfile } from '../domain/signup-profile';
import type { SignupDocument } from '../domain/signup-documents';
import { nextPreviewLetter, SCENARIOS, type ScenarioKey } from '../mock/scenarios';
import { findNewsQuestion } from '../mock/news-questions';
import { blockIntroduction, hasSafetyReport } from '../domain/connection-safety';
import { createShopSlice, type ShopSlice } from './shop-slice';
import { emptyShop, paidUntil } from '../domain/shop';
import { reviewKey, savePreviewVenueReview, type OwnVenueReviews } from '../domain/venue-reviews';
import { type AppointmentDto, isNewsReaction, type ConditionKind, type GalpiInputState, type GalpiMemoryDto, type IntroductionStandingDto, type LetterDto, type LettersDto, type NewsReaction, type OwnVenueVisit, type PersonMessageDto, type RoomDto, type RoomsDto, type VenueFeedbackInput } from '@prologue/shared';
import { answerQuickReplyLocally, markQuickReply } from '../domain/galpi-quick-reply';
import { finishCheck, setFilter, setVisible, startCheck } from '../domain/conditions';

export const MAX_QUESTION_REPLY = 100;
/**
 * 아직 대화에 들어가지 못한 내 말 — 서버로 보내는 중(sending)이거나 보내지 못했다(reason 은 서버 연결 때만).
 * skipped: "다른 얘기 할래요"로 보낸 말 — 대화방을 나갔다 와서 다시 보내도 건너뛰기로 간다 (PR #17 Codex)
 */
export type FailedGalpiReply = { id: string; kind: 'text'; from: 'me'; text: string; at: string; sending?: boolean; reason?: GalpiFailure; skipped?: true };
type QuestionActivity = {
  answer?: string;
  /** 답변 키별 내 반응. 한 답변에 여러 개 달 수 있다 */
  reactions: Record<string, NewsReaction[]>;
  comments?: Record<string, { key: string; text: string }[]>;
};

let seq = 0;
function ctx(): A.Ctx {
  return { now: new Date(), newId: () => `local-${Date.now().toString(36)}-${(seq += 1)}` };
}

export interface AppStore extends AppState, ShopSlice {
  venueReviewPreview: boolean;
  previewVenueReviews: OwnVenueReviews;
  savePreviewVenueReview: (key: string, input: VenueFeedbackInput | null) => boolean;
  seenHomeItems: Record<'friends' | 'news', string[]>;
  blockIntroduction: (target: { letterId?: string; roomId?: string }) => void;
  reportReceipts: { key: string; at: string }[];
  recordPreviewReport: (key: string) => void;
  markHomeItemsSeen: (section: 'friends' | 'news', ids: string[]) => void;
  questionActivity: Record<string, QuestionActivity>;
  saveQuestionAnswer: (questionId: string, text: string, mode: 'post' | 'edit') => void;
  deleteQuestionAnswer: (questionId: string) => void;
  addQuestionComment: (questionId: string, answerKey: string, text: string) => void;
  changeOwnComment: (questionId: string, answerKey: string, commentKey: string, change: { text: string } | 'delete') => void;
  toggleQuestionReaction: (questionId: string, replyKey: string, reaction: string) => void;
  chatConsent: boolean;
  advertisingPushConsent: boolean;
  letterAlertsEnabled: boolean;
  setLetterAlertsEnabled: (enabled: boolean) => void;
  setAdvertisingPushConsent: (consent: boolean) => void;
  confirmSignupConsent: (advertisingPushConsent: boolean) => void;
  saveReligionChoice: (value: string | null) => void;
  resetSignupConsent: () => void;
  /** 본인인증 결과의 성별·출생연도를 내 프로필에 둔다 (가입 연결 설계 6.2) */
  setIdentityResult: (result: { gender: 'male' | 'female'; birthYear: number }) => void;
  /** 가입 동의 화면에서 체크한 문서 — 약관 상세의 "동의하고 돌아가기"도 여기에 체크한다 */
  signupChecked: SignupDocument[];
  setSignupChecked: (ids: SignupDocument[]) => void;
  signupProfile: SignupProfile | null;
  saveSignupProfile: (profile: SignupProfile, confirmedReligion?: string | null) => void;
  scenario: ScenarioKey;
  galpiChatAccess: 'trial' | 'expired' | 'member';
  galpiAnnouncements: { id: string; message: string }[];
  /** 체험이 끝나는 시각. 사용자가 체험을 시작하기 전에는 null — 한 사람당 한 번 (컨셉 v2 5.4) */
  trialEndsAt: number | null;
  startTrial: () => boolean;
  /** 미리보기 전용 — 운영자가 넣는 출시 진행률. 100이면 소개가 열린다 */
  setMockLaunchProgress: (progress: number) => void;
  /** 구독 권유를 거절한 뒤 다시 권하지 않는 끝 시각 (컨셉 v2 5.2) */
  pitchRestUntil: number | null;
  answerSubscriptionOffer: (id: string, answer: 'accepted' | 'later' | 'mute') => void;
  submitNoShowAppeal: (text: string) => boolean;
  decideMockNoShowAppeal: (outcome: 'accepted' | 'rejected') => void;
  refreshTrialAccess: () => void;
  /** 편지 없이 오래 기다렸으면 갈피가 알리고, 구독자에게 기다림 보상을 준다 (컨셉 v2 3.5) */
  refreshLetterWait: () => void;
  answerPassHelp: (id: string, answer: 'yes' | 'no') => void;
  answerNewsQuestion: (id: string, text: string) => void;
  startConditionCheck: (kind: ConditionKind) => boolean;
  finishMockConditionCheck: (kind: ConditionKind, level: number) => void;
  setConditionFilter: (kind: ConditionKind, filter: number | null) => void;
  setConditionVisible: (kind: ConditionKind, visible: boolean) => void;
  shareNewsAnswer: (id: string, share: 'posted' | 'kept') => void;
  requestNextIntroduction: () => boolean;
  introductionRequest: IntroductionRequest | null;
  cancelIntroductionRequest: () => void;
  deliverRequestedIntroduction: (requestId: string, recipient?: string | null) => void;
  introductionCriteria: IntroductionCriteria | null;
  /** 서버에 올린 사진 — 사진 주소 → 서버 사진 ID. 저장할 때 다시 올리지 않으려고 쓴다 */
  serverPhotoIds: Record<string, string>;
  setServerPhotoIds: (ids: Record<string, string>) => void;
  /** 계정이 바뀔 때 — 앞 계정의 프로필·사진 ID·대화를 비우고 앱을 처음 연 상태로 */
  resetAccountData: () => void;
  /** 서버에 저장된 기본 프로필을 내 프로필로 둔다 — 다른 기기·다시 로그인할 때 */
  loadServerProfile: (profile: SignupProfile, photoIds: Record<string, string>, identity?: { gender: 'male' | 'female' | null; birthYear: number | null }) => void;
  saveIntroductionCriteria: (input: IntroductionCriteria) => void;
  loadScenario: (key: ScenarioKey) => void;
  beginSession: () => void;
  startFirstRun: () => void;
  galpiDraft: string;
  setGalpiDraft: (text: string) => void;
  failedGalpiReplies: FailedGalpiReply[];
  sendToGalpi: (text: string, opts?: { skipped?: boolean; offline?: boolean; retryId?: string }) => void;
  /** 서버 연결 — 첫 만남·다시 열기로 받은 대화를 놓는다 */
  showServerGalpi: (messages: AppState['galpiMessages']) => void;
  /** 서버 연결 — 나중에 가져온 갈피의 답을 덧붙인다(같은 말은 한 번만) */
  addServerGalpi: (messages: AppState['galpiMessages']) => void;
  /** 서버 연결 — 보낼 말을 '보내는 중'으로 놓고 그 id 를 준다. 다시 보내기면 같은 id(건너뛰기였는지도 그 말에 남아 있다) */
  queueGalpiReply: (text: string, retryId?: string, skipped?: boolean) => string;
  /** 서버 연결 — 보낸 결과로 '보내는 중'을 대화에 넣거나 실패로 바꾼다 */
  settleGalpiReply: (id: string, result: GalpiServerResult) => void;
  /**
   * 지금 갈피에게 말할 수 있는가 — 서버가 준 입력 상태(에이전트 설계 9장). null 이면 앱 안의 예시 규칙을 따른다.
   * 앱이 막는 것은 편의이고 지키는 것은 서버다
   */
  galpiInput: GalpiInputState | null;
  setGalpiInput: (input: GalpiInputState | null) => void;
  /** 갈피가 기억하는 것 — 서버에서 불러온 내 서고의 문장. null 은 아직 불러오지 않음(로그인 전·미리보기 밖) */
  galpiMemories: GalpiMemoryDto[] | null;
  setGalpiMemories: (memories: GalpiMemoryDto[] | null) => void;
  removeGalpiMemory: (id: string) => void;
  /** 갈피가 건넨 버튼에 답하기 — 앱 안의 예시. 서버에 이어져 있으면 서버의 답으로 바꾼다 */
  answerGalpiQuickReply: (messageId: string, key: string) => void;
  /** 서버에 이어진 때 버튼 닫기(key)·다시 열기(null) — 고른 말은 서버가 돌려준다 */
  markGalpiQuickReply: (messageId: string, key: string | null) => void;
  confirmMeetingAreas: (messageId: string, areas: string[]) => void;
  /** 서버가 첫 소개 준비를 마쳤다고 할 때 — 이야기 마침만 켠다. 소개 요청(예시 편지)은 만들지 않는다 (소개 준비 연결 설계) */
  setIntroReady: (ready: boolean) => void;
  answerMeetingFollowup: (meetingKey: string, answer: A.MeetingAnswer) => void;
  saveMeetingFeedbackCriterion: (meetingKey: string, key: FeedbackKey | null, scope: FeedbackScope) => void;
  useVenueFeedbackCriterion: (key: FeedbackKey, suggestionId: string) => void;
  openGalpiChat: () => void;
  markGalpiRead: (visibleIds?: string[]) => void;
  /** 기기에 남긴 읽은 위치를 되살린다 — 지금보다 나중일 때만 */
  restoreGalpiRead: (at: string | null) => void;
  chooseLetterCandidate: (letterId: string, candidateId: string) => void;
  changeOwnLetterStory: (letterId: string, storyId: string | null, change: OwnStoryChange) => void;
  saveLetterTaste: (letterId: string, draft: string) => boolean;
  allowProfileSharing: (letterId: string) => void;
  withdrawProfileSharing: (letterId: string) => void;
  simulateOtherSharing: (letterId: string) => void;
  markLetterOpened: (letterId: string) => void;
  answerLetter: (letterId: string, answer: 'accept' | 'pass', options?: { reason?: string; ticketId?: string }) => void;
  simulateMutualAccept: (letterId: string) => void;
  /** 서버 계정 — 서버에서 편지를 받았다. 이후 편지 동작은 서버로 간다(lib/letters-sync). 계정이 바뀌면 지워진다 */
  serverLetters: boolean;
  /** 서버 계정 — 받은 편지로 바꾸고 소개 쉬기를 서버 값으로 둔다. 서버에 없는 편지는 남기지 않는다 */
  showServerLetters: (value: LettersDto) => void;
  /** 서버 계정 — 답한 뒤 돌아온 편지 하나를 바꾼다 */
  showServerLetter: (value: LetterDto) => void;
  /** 서버 계정 — 서버에 저장한 소개 쉬기를 둔다 */
  showServerPause: (paused: boolean) => void;
  /** 서버 계정 — 내 소개 상태(만남에 관한 안내, 편지가 준 기간). 옛 서버면 null. 계정이 바뀌면 지워진다 */
  serverStanding: IntroductionStandingDto | null;
  showServerStanding: (value: IntroductionStandingDto) => void;
  /** 서버 계정 — 서버에 저장한 이야기 먼저 보여 주기를 둔다 */
  showServerLead: (on: boolean) => void;
  /** 서버 계정 — 서버에서 대화방을 받았다. 이후 대화 동작은 서버로 간다(lib/rooms-sync). 계정이 바뀌면 지워진다 */
  serverRooms: boolean;
  /** 서버 계정 — 받은 대화방으로 바꾼다. 서버에 없는 대화방(나갔거나 끊긴 것)은 남기지 않는다 */
  showServerRooms: (value: RoomsDto, reads?: Record<string, string>) => void;
  /** 서버 계정 — 끝낸 뒤 돌아온 대화방 하나를 바꾼다 */
  showServerRoom: (value: RoomDto) => void;
  /** 서버 계정 — 받은 메시지를 붙인다 */
  showServerMessages: (roomId: string, messages: PersonMessageDto[], fetched?: boolean) => void;
  /** 서버 계정 — 대화방의 약속 목록을 카드와 만남에 씌운다 (약속과 만남 설계 7장) */
  showServerAppointments: (roomId: string, appointments: AppointmentDto[]) => void;
  /** 갈피에게 답한 참석을 그 약속의 만남에 남긴다 */
  markServerAttendance: (appointmentId: string, attendance: NonNullable<Meeting['attendance']>) => void;
  /** 서버의 내 장소 후기 자리 — 목록에 없는 대화방의 만남도 후기 줄이 열린다 */
  showServerVisits: (visits: OwnVenueVisit[]) => void;
  addPendingPersonMessage: (roomId: string, clientId: string, text: string) => void;
  failPersonMessage: (roomId: string, clientId: string) => void;
  /** 끝난 대화에서 나가기 — 이 기기의 목록에서 지운다 */
  leaveConnection: (connectionId: string) => void;
  simulatePartnerDecision: (letterId: string, choice: 'agree' | 'decline' | 'expire') => void;
  markCelebrated: (connectionId: string) => void;
  sendToPerson: (connectionId: string, text: string, proposal?: MeetingDetails, target?: A.MeetingProposalTarget) => boolean;
  acceptMeeting: (connectionId: string, messageId: string) => void;
  cancelMeeting: (connectionId: string, proposalId: string) => void;
  declineMeeting: (connectionId: string, messageId: string) => void;
  markPersonRead: (connectionId: string) => void;
  endConnection: (connectionId: string) => void;
  /** 대화 성립 뒤 상대가 말없이 사라졌다고 알린다 — 남겨진 나에게만 묻는다 (컨셉 v2 4.2 ④) */
  reportFadedConversation: (connectionId: string) => void;
  keepWaitingForReply: (connectionId: string) => void;
  windUp: () => void;
  pickTasteCard: (cardId: string, picked: 0 | 1) => void;
  answerLightIntro: (id: string, answer: 'accept' | 'pass', reason?: string) => void;
  removeChapter: (chapterId: string) => void;
  removeTasteRecord: (id: string) => void;
  setSetting: (key: keyof AppState['settings'], value: boolean) => void;
}

function introductionRequest(kind: IntroductionRequest['kind']): IntroductionRequest {
  const context = ctx();
  return { id: context.newId(), requestedAt: context.now.getTime(), kind };
}

function confirmAreaCard(state: AppStore, messageId: string, criteria: IntroductionCriteria): Partial<AppStore> {
  const context = ctx();
  const at = context.now.toISOString();
  const firstReady = !state.letters.length && !state.galpiMessages.some(m => m.kind === 'firstIntroReady');
  const messages = state.galpiMessages.map(m => m.id === messageId && m.kind === 'meetingAreaCheck'
    ? { ...m, areas: criteria.meetingAreas, confirmed: true } : m);
  // 소개가 열리기 전이면 준비만 마치고, 첫 소개는 열릴 때 시작한다 (컨셉 v2 8장)
  if (firstReady && gathering(state)) {
    messages.push({ id: context.newId(), kind: 'text', from: 'galpi', at, text: LAUNCH_READY_NOTE });
    return { introductionCriteria: criteria, signupProfile: state.signupProfile ? { ...state.signupProfile, ...criteria } : null,
      interview: { ...state.interview, completed: true }, galpiMessages: messages };
  }
  if (firstReady) {
    messages.push({ id: context.newId(), kind: 'firstIntroReady', from: 'galpi', at },
      { id: context.newId(), kind: 'text', from: 'galpi', at, text: '기다리는 동안에도 편하게 이야기해요. 다음에 만나면 들러 보고 싶은 곳이 있어요?' });
  }
  return { introductionCriteria: criteria, signupProfile: state.signupProfile ? { ...state.signupProfile, ...criteria } : null,
    interview: firstReady ? { ...state.interview, completed: true } : state.interview, galpiMessages: messages,
    introductionRequest: firstReady && !state.settings.pauseLetters ? introductionRequest('first') : state.introductionRequest };
}

const INITIAL: ScenarioKey = 'firstRun';
const TRIAL_FOLLOWUP_ID = 'trial-followup';
export const trialFollowupAt = (endsAt: number) => endsAt - POLICY.trial.followupHoursBefore * 3_600_000;

export const useAppStore = create<AppStore>()((set, get, api) => ({
  ...createShopSlice(set, get, api),
  ...SCENARIOS[INITIAL](new Date()),
  venueReviewPreview: false,
  previewVenueReviews: {},
  savePreviewVenueReview: (key, input) => {
    const state = get();
    const meeting = state.meetings.find(item => reviewKey(item) === key);
    if (!__DEV__ || !state.venueReviewPreview || !meeting || meeting.reviewAppointmentId) return false;
    const reviews = savePreviewVenueReview(state.previewVenueReviews, meeting, input, new Date());
    if (reviews === state.previewVenueReviews) return false;
    set({ previewVenueReviews: reviews });
    return true;
  },
  scenario: INITIAL,
  blockIntroduction: target => set(s => blockIntroduction(s, target, new Date())),
  reportReceipts: [],
  recordPreviewReport: key => set(s => s.reportReceipts.some(r => r.key === key) ? s :
    { reportReceipts: [...s.reportReceipts, { key, at: new Date().toISOString() }] }),
  galpiChatAccess: 'trial',
  galpiAnnouncements: [],
  galpiDraft: '',
  setGalpiDraft: text => set({ galpiDraft: text }),
  failedGalpiReplies: [],
  galpiInput: null,
  setGalpiInput: input => set({ galpiInput: input }),
  galpiMemories: null,
  setGalpiMemories: memories => set({ galpiMemories: memories }),
  removeGalpiMemory: id => set(s => ({ galpiMemories: s.galpiMemories?.filter(memory => memory.id !== id) ?? null })),
  answerGalpiQuickReply: (messageId, key) => set(s => {
    const galpiMessages = answerQuickReplyLocally(s.galpiMessages, messageId, key, ctx());
    return galpiMessages === s.galpiMessages ? s : { galpiMessages };
  }),
  markGalpiQuickReply: (messageId, key) => set(s => {
    const galpiMessages = markQuickReply(s.galpiMessages, messageId, key);
    return galpiMessages === s.galpiMessages ? s : { galpiMessages };
  }),
  trialEndsAt: null,
  setMockLaunchProgress: progress => set(s => {
    if (!gathering(s)) return s;
    const now = new Date();
    const at = now.toISOString();
    const next = Math.max(0, Math.min(100, progress));
    if (next < 100) {
      const note = launchProgressNote(s.launch.progress, next);
      return { launch: { ...s.launch, progress: next },
        ...(note ? { galpiMessages: [...s.galpiMessages, { id: `launch-${+now}`, kind: 'text', from: 'galpi', at, text: note }] } : {}) };
    }
    // 열리는 순간 "소개 받을래요?" 확인은 두지 않는다. 준비를 마친 사람은 바로 첫 소개를 기다린다
    const ready = s.interview.completed && !s.letters.length && !s.settings.pauseLetters
      && !s.galpiMessages.some(m => m.kind === 'firstIntroReady' || (m.kind === 'meetingAreaCheck' && !m.confirmed));
    return {
      launch: { progress: 100, openedAt: at },
      galpiMessages: [...s.galpiMessages, { id: `launch-open-${+now}`, kind: 'text', from: 'galpi', at, text: LAUNCH_OPENED_NOTE },
        ...(ready ? [{ id: `launch-ready-${+now}`, kind: 'firstIntroReady' as const, from: 'galpi' as const, at }] : [])],
      ...(ready ? { introductionRequest: introductionRequest('first') } : {}),
    };
  }),
  startTrial: () => {
    const s = get();
    // 소개가 열리기 전에는 모두 무료라 체험을 아낀다 (컨셉 v2 8장)
    if (s.galpiChatAccess !== 'trial' || s.trialEndsAt !== null || gathering(s)) return false;
    const now = Date.now();
    const tickets = Array.from({ length: POLICY.trial.tickets }, (_, i) => ({ id: `trial-${now}-${i}`, kind: 'free' as const }));
    set({ trialEndsAt: now + POLICY.trial.days * 86_400_000, tickets: [...s.tickets, ...tickets] });
    return true;
  },
  pitchRestUntil: null,
  answerSubscriptionOffer: (id, answer) => {
    const s = get();
    const offer = s.galpiMessages.find(m => m.id === id);
    if (answer === 'accepted' && offer?.kind === 'subscriptionOffer' && offer.offer === 'trial' && !get().startTrial()) return;
    const next = answerOffer(get(), id, answer, Date.now());
    if (next) set(next);
  },
  submitNoShowAppeal: text => {
    const s = get();
    const next = submitNoShowAppeal(s, text, new Date());
    if (next === s) return false;
    set({ noShowAppeal: next.noShowAppeal });
    return true;
  },
  decideMockNoShowAppeal: outcome => {
    if (!__DEV__) return;
    set(s => ({ noShowAppeal: decideMockNoShowAppeal(s, outcome, new Date()).noShowAppeal }));
  },
  refreshTrialAccess: () => set(s => {
    if (s.galpiChatAccess !== 'trial' || s.trialEndsAt === null) return s;
    const now = Date.now();
    if (now >= s.trialEndsAt) return { galpiChatAccess: 'expired' };
    // 끝나기 하루 전 한 번 묻는다. 자동으로 유료로 넘어가지 않는다 (컨셉 v2 5.4)
    if (now < trialFollowupAt(s.trialEndsAt) || s.galpiMessages.some(m => m.id === TRIAL_FOLLOWUP_ID)) return s;
    const at = new Date(now).toISOString();
    // 권유를 거절하고 쉬는 중이면 끝난다는 사실만 알린다 (5.2)
    return { galpiMessages: [...s.galpiMessages, canPitch(s, now)
      ? { id: TRIAL_FOLLOWUP_ID, kind: 'subscriptionOffer', from: 'galpi', offer: 'continue', at }
      : { id: TRIAL_FOLLOWUP_ID, kind: 'text', from: 'galpi', at, text: '체험이 내일 끝나요. 그대로 두면 무료로 돌아가고, 결제는 되지 않아요.' }] };
  }),
  refreshLetterWait: () => set(s => {
    // 서버 계정은 서버의 갈피가 말한다 — 예시 카드를 겹쳐 더하지 않는다
    if (s.serverLetters) return s;
    const now = new Date();
    // 연속으로 넘겨졌으면 갈피가 먼저 묻는다 (컨셉 v2 3.5 ②)
    if (passHelpDue(s)) return { galpiMessages: [...s.galpiMessages, { id: `pass-help-${+now}`, kind: 'passHelp', from: 'galpi', at: now.toISOString() }] };
    const sub = s.shopLedger.membership;
    const reward = waitRewardDue(s, sub, now);
    if (!reward && !waitingNoteDue(s, now)) return s;
    const at = now.toISOString();
    const membership = reward && sub ? { ...sub, waitRewards: [...(sub.waitRewards ?? []), { at, period: sub.period }] } : sub;
    return {
      galpiMessages: [...s.galpiMessages, { id: `wait-${+now}`, kind: 'waitingNote', from: 'galpi', at,
        ...(reward && membership ? { rewardUntil: paidUntil(membership).toISOString() } : {}) }],
      ...(reward ? { shopLedger: { ...s.shopLedger, membership } } : {}),
    };
  }),
  answerPassHelp: (id, answer) => set(s => ({ galpiMessages: s.galpiMessages.map(m =>
    m.id === id && m.kind === 'passHelp' && !m.answer ? { ...m, answer } : m) })),
  // 조건 정보 세 겹 (컨셉 v2 6장) — 확인 결과는 서버가 정한다. 미리보기에서만 결과를 골라 끝낸다
  startConditionCheck: kind => {
    const s = get();
    const next = startCheck(s.conditions, s.shopLedger, kind, new Date());
    if (!next) return false;
    set({ conditions: next.conditions, shopLedger: next.shop });
    return true;
  },
  finishMockConditionCheck: (kind, level) => {
    if (!__DEV__) return;
    set(s => { const conditions = finishCheck(s.conditions, kind, level, new Date()); return conditions ? { conditions } : s; });
  },
  setConditionFilter: (kind, filter) => set(s => { const conditions = setFilter(s.conditions, kind, filter); return conditions ? { conditions } : s; }),
  setConditionVisible: (kind, visible) => set(s => { const conditions = setVisible(s.conditions, kind, visible); return conditions ? { conditions } : s; }),
  answerNewsQuestion: (id, draft) => set(s => {
    const answer = draft.replace(/\s+/g, ' ').trim();
    if (!answer || answer.length > MAX_QUESTION_REPLY) return s;
    return { galpiMessages: s.galpiMessages.map(m => m.id === id && m.kind === 'newsQuestion' && !m.answer ? { ...m, answer } : m) };
  }),
  // 갈피에게 한 답을 소식에도 익명으로 올린다 (컨셉 v2 7장 반대 방향). 소식에 이미 답했으면 올리지 않는다
  shareNewsAnswer: (id, share) => set(s => {
    const message = s.galpiMessages.find(m => m.id === id);
    if (message?.kind !== 'newsQuestion' || !message.answer || message.share) return s;
    const activity = s.questionActivity[message.questionId] ?? { reactions: {} };
    if (share === 'posted' && (activity.answer || !findNewsQuestion(message.questionId))) return s;
    return {
      galpiMessages: s.galpiMessages.map(m => m.id === id ? { ...message, share } : m),
      ...(share === 'posted' ? { questionActivity: { ...s.questionActivity, [message.questionId]: { ...activity, answer: message.answer } } } : {}),
    };
  }),
  introductionRequest: null,
  introductionCriteria: null,
  serverPhotoIds: {},
  setServerPhotoIds: ids => set({ serverPhotoIds: ids }),
  resetAccountData: () => { get().loadScenario(get().scenario); set({ serverPhotoIds: {} }); },
  loadServerProfile: (input, photoIds, identity) => set((s) => {
    if (!isBasicProfileComplete(input)) return s;
    const known = { ...(identity?.gender ? { gender: identity.gender } : {}),
      ...(identity?.birthYear ? { age: new Date().getFullYear() - identity.birthYear } : {}) };
    const criteria = criteriaFrom(input);
    const profile = { ...input, ...criteria };
    return {
      signupProfile: profile, introductionCriteria: criteria, serverPhotoIds: photoIds,
      me: {
        ...s.me, ...known, area: profile.area, selfIntroduction: profile.selfIntroduction, allowedConditions: letterDetails(profile, 'labeled'),
        practical: [activityLine(profile), ...introductionFacts(profile)],
      },
    };
  }),
  saveIntroductionCriteria: input => set(s => {
    if (!validAgeRange(input)) return s;
    const criteria = criteriaFrom(input);
    const pending = s.galpiMessages.find(m => m.kind === 'meetingAreaCheck' && !m.confirmed);
    const priorAreas = savedCriteria(s).meetingAreas;
    const changedAreas = criteria.meetingAreas.length !== priorAreas.length || criteria.meetingAreas.some(area => !priorAreas.includes(area));
    if (pending && changedAreas && criteria.meetingAreas.length) return confirmAreaCard(s, pending.id, criteria);
    return { introductionCriteria: criteria, signupProfile: s.signupProfile ? { ...s.signupProfile, ...criteria } : null };
  }),
  requestNextIntroduction: () => {
    const s = get();
    const now = new Date();
    if (gathering(s) || s.settings.pauseLetters || introductionsPausedForNoShow(s, now) || !s.interview.completed || s.introductionRequest || pinnedLetter(s.letters, now)
      || s.galpiMessages.some(m => m.kind === 'meetingAreaCheck' && !m.confirmed)
      || !remainingIntroductions(s.letters, now, s.galpiChatAccess === 'member', s.connections)) return false;
    set({ introductionRequest: introductionRequest('next') });
    return true;
  },
  cancelIntroductionRequest: () => set(s => s.introductionRequest?.kind === 'next' ? { introductionRequest: null } : s),
  deliverRequestedIntroduction: (requestId, recipient) => set(s => {
    if (s.introductionRequest?.id !== requestId) return s;
    const next = nextPreviewLetter(s, new Date(), s.galpiChatAccess === 'member', savedCriteria(s));
    if (!next) return s;
    const delivered = next.galpiMessages ?? s.galpiMessages;
    const previous = new Set(s.galpiMessages.map(m => m.id));
    // 편지가 왔을 때 체험을 아직 쓰지 않았으면 갈피가 한 번 알린다 (5.4)
    const offer = trialOfferAfterLetter({ ...s, galpiMessages: delivered }, `trial-offer-${requestId}`, Date.now());
    const messages = offer ? [...delivered, offer] : delivered;
    return { ...next, introductionRequest: null, galpiMessages: recipient
      ? messages.map(m => m.kind === 'letter' && !previous.has(m.id) ? { ...m, receivedFor: recipient } : m) : messages };
  }),
  questionActivity: {},
  seenHomeItems: { friends: [], news: [] },
  markHomeItemsSeen: (section, ids) => set(s => {
    const seen = s.seenHomeItems[section];
    const added = ids.filter(id => !seen.includes(id));
    return added.length ? { seenHomeItems: { ...s.seenHomeItems, [section]: [...seen, ...added] } } : s;
  }),
  saveQuestionAnswer: (questionId, text, mode) => set(s => {
    const answer = text.replace(/\s+/g, ' ').trim();
    const activity = s.questionActivity[questionId] ?? { reactions: {} };
    if (!findNewsQuestion(questionId) || !answer || answer.length > MAX_QUESTION_REPLY || Boolean(activity.answer) !== (mode === 'edit')) return s;
    return { questionActivity: { ...s.questionActivity, [questionId]: { ...activity, answer } } };
  }),
  deleteQuestionAnswer: questionId => set(s => {
    const activity = s.questionActivity[questionId];
    if (!activity?.answer) return s;
    const comments = { ...activity.comments };
    delete comments.mine;
    const reactions = { ...activity.reactions };
    delete reactions.mine;
    return { questionActivity: { ...s.questionActivity, [questionId]: { ...activity, answer: undefined, comments, reactions } } };
  }),
  addQuestionComment: (questionId, answerKey, draft) => set(s => {
    const text = draft.replace(/\s+/g, ' ').trim();
    const activity = s.questionActivity[questionId] ?? { reactions: {} };
    const hasAnswer = answerKey === 'mine' ? !!activity.answer
      : findNewsQuestion(questionId)?.replies.some(reply => reply.key === answerKey);
    if (!hasAnswer || !text || text.length > MAX_QUESTION_REPLY) return s;
    const comments = { ...activity.comments };
    comments[answerKey] = [...(comments[answerKey] ?? []), { key: ctx().newId(), text }];
    return { questionActivity: { ...s.questionActivity, [questionId]: { ...activity, comments } } };
  }),
  changeOwnComment: (questionId, answerKey, commentKey, change) => set(s => {
    const activity = s.questionActivity[questionId];
    const own = activity?.comments?.[answerKey];
    if (!own?.some(comment => comment.key === commentKey)) return s;
    let updated;
    if (change === 'delete') {
      updated = own.filter(comment => comment.key !== commentKey);
    } else {
      const text = change.text.replace(/\s+/g, ' ').trim();
      if (!text || text.length > MAX_QUESTION_REPLY) return s;
      updated = own.map(comment => comment.key === commentKey ? { ...comment, text } : comment);
    }
    const comments = { ...activity.comments, [answerKey]: updated };
    return { questionActivity: { ...s.questionActivity, [questionId]: { ...activity, comments } } };
  }),
  toggleQuestionReaction: (questionId, replyKey, reaction) => set(s => {
    const activity = s.questionActivity[questionId] ?? { reactions: {} };
    const hasAnswer = replyKey === 'mine' ? !!activity.answer
      : findNewsQuestion(questionId)?.replies.some(reply => reply.key === replyKey);
    if (!hasAnswer || !isNewsReaction(reaction)) return s;
    const mine = activity.reactions[replyKey] ?? [];
    const next = mine.includes(reaction) ? mine.filter(key => key !== reaction) : [...mine, reaction];
    return { questionActivity: { ...s.questionActivity, [questionId]: { ...activity, reactions: { ...activity.reactions, [replyKey]: next } } } };
  }),
  signupProfile: null,
  chatConsent: false,
  advertisingPushConsent: false,
  letterAlertsEnabled: false,
  setLetterAlertsEnabled: enabled => set({ letterAlertsEnabled: enabled }),
  setAdvertisingPushConsent: consent => set({ advertisingPushConsent: consent }),
  confirmSignupConsent: (advertisingPushConsent) => set({ chatConsent: true, advertisingPushConsent }),
  resetSignupConsent: () => set({ chatConsent: false, advertisingPushConsent: false, signupChecked: [] }),
  // 생일은 받지 않으므로 나이는 올해 − 출생연도 (서버의 나이 기준과 같다)
  setIdentityResult: ({ gender, birthYear }) => set(s => ({ me: { ...s.me, gender, age: new Date().getFullYear() - birthYear } })),
  signupChecked: [],
  setSignupChecked: ids => set({ signupChecked: ids }),
  saveReligionChoice: (value) => set((s) => {
    if (value !== null && !religionOptions.includes(value)) return s;
    if (!s.signupProfile) return s;
    const profile = { ...s.signupProfile, religion: value ? { value, visible: false } : null };
    return { signupProfile: profile, me: { ...s.me, allowedConditions: letterDetails(profile, 'labeled') } };
  }),
  saveSignupProfile: (input, confirmedReligion = null) => set((s) => {
    const religion = confirmedReligion && religionOptions.includes(confirmedReligion)
      ? { value: confirmedReligion, visible: false } : null;
    const criteria = s.signupProfile ? criteriaFrom(input) : criteriaFrom({ ...input,
      ...(s.introductionCriteria ?? {}), meetingAreas: s.introductionCriteria?.meetingAreas ??
        (input.meetingAreas.length ? input.meetingAreas : savedCriteria(s).meetingAreas) });
    const profile = { ...input, ...criteria, selfIntroduction: input.selfIntroduction?.trim() ?? '', religion };
    return {
      ...(!s.firstRunDone ? A.startFirstRun(s, ctx()) : {}),
      signupProfile: profile, introductionCriteria: criteria,
      me: {
        ...s.me, area: profile.area, selfIntroduction: profile.selfIntroduction, badges: [], allowedConditions: letterDetails(profile, 'labeled'),
        practical: [activityLine(profile), ...introductionFacts(profile)],
      },
    };
  }),
  loadScenario: (key) => {
    const sample = SCENARIOS[key](new Date());
    set({ venueReviewPreview: typeof __DEV__ !== 'undefined' && __DEV__, previewVenueReviews: {} });
    const ended = key === 'trialEnded';
    const longWait = key === 'longWait';
    set({ ...sample, scenario: key, signupProfile: null, questionActivity: {}, introductionCriteria: null,
      shopLedger: longWait ? { ...emptyShop(), membership: { startedAt: new Date(Date.now() - 14 * 86_400_000).toISOString(), months: 1, period: 0, renews: false } } : emptyShop(),
      introductionRequest: key === 'firstIntroReady' ? introductionRequest('first') : null,
      seenHomeItems: { friends: [], news: [] }, reportReceipts: [], letterAlertsEnabled: false,
      galpiChatAccess: ended ? 'expired' : longWait ? 'member' : 'trial', pitchRestUntil: null,
      trialEndsAt: ended ? Date.now() - 3_600_000 : null, galpiDraft: '', failedGalpiReplies: [], galpiInput: null, galpiReadIds: [],
      chatConsent: false, advertisingPushConsent: false, signupChecked: [] });
  },
  beginSession: () => {
    set((s) => A.beginSession(s, ctx()));
    get().refreshLetterWait();
  },
  startFirstRun: () => set((s) => A.startFirstRun(s, ctx())),
  sendToGalpi: (text, opts) => set(s => {
    const context = ctx();
    const retry = opts?.retryId ? s.failedGalpiReplies.find(reply => reply.id === opts.retryId) : undefined;
    if (opts?.retryId && !retry) return s;
    const body = (retry ? retry.text : text).trim();
    if (!body) return s;
    const trialOver = s.galpiChatAccess === 'trial' && s.trialEndsAt !== null && context.now.getTime() >= s.trialEndsAt;
    const current = trialOver ? { ...s, galpiChatAccess: 'expired' as const } : s;
    if (opts?.offline) {
      if (retry) return s;
      return { galpiDraft: '', failedGalpiReplies: [...s.failedGalpiReplies,
        { id: context.newId(), kind: 'text', from: 'me', text: body, at: context.now.toISOString() }] };
    }
    const next = A.sendToGalpi(s, body, context, opts);
    return { ...next, galpiChatAccess: current.galpiChatAccess, galpiDraft: retry ? s.galpiDraft : '',
      failedGalpiReplies: retry ? s.failedGalpiReplies.filter(reply => reply.id !== retry.id) : s.failedGalpiReplies };
  }),
  openGalpiChat: () => {
    get().refreshShopAccess();
    get().refreshTrialAccess();
    get().refreshLetterWait();
    set(s => {
      const context = ctx();
      // 갈피가 정해진 때에 먼저 묻는 말은 무료에도 간다 (컨셉 v2 5.2)
      return A.openGalpiChat(s, context);
    });
  },
  answerMeetingFollowup: (meetingKey, answer) => set(s => A.answerMeetingFollowup(s, meetingKey, answer, ctx())),
  saveMeetingFeedbackCriterion: (meetingKey, key, scope) => set(s => setFeedbackCriterion(s, meetingKey, key, scope, new Date())),
  useVenueFeedbackCriterion: (key, suggestionId) => set(s => {
    if (s.meetings.some(m => m.feedbackCriterion?.scope === 'once' && m.feedbackCriterion.key === key
      && m.feedbackCriterion.usedFor === suggestionId)) return s;
    const match = activeFeedbackCriteria(s, 'venue').find(item => item.criterion.key === key);
    return match ? { meetings: useFeedbackCriterion(s.meetings, match.meeting, suggestionId) } : s;
  }),
  showServerGalpi: messages => set(s => ({ firstRunDone: true, galpiMessages: mergeServerMessages(s.galpiMessages, messages, true) })),
  addServerGalpi: messages => set(s => messages.length ? { galpiMessages: mergeServerMessages(s.galpiMessages, messages, false) } : s),
  queueGalpiReply: (text, retryId, skipped) => {
    const id = retryId ?? ctx().newId();
    set(s => retryId
      ? { failedGalpiReplies: s.failedGalpiReplies.map(r => r.id === id ? { ...r, sending: true, reason: undefined } : r) }
      : { galpiDraft: '', failedGalpiReplies: [...s.failedGalpiReplies,
        { id, kind: 'text', from: 'me', text, at: new Date().toISOString(), sending: true, ...(skipped ? { skipped: true as const } : {}) }] });
    return id;
  },
  // 보내던 말이 없으면(계정이 바뀌어 상태가 지워졌으면) 늦게 온 결과는 버린다 — 직전 계정의 대화가 되살아나지 않게
  settleGalpiReply: (id, result) => set(s => !s.failedGalpiReplies.some(r => r.id === id) ? s : result.kind === 'ok'
    ? { galpiMessages: mergeServerMessages(s.galpiMessages, result.messages, false),
      failedGalpiReplies: s.failedGalpiReplies.filter(r => r.id !== id) }
    : { failedGalpiReplies: s.failedGalpiReplies.map(r => r.id === id ? { ...r, sending: false, reason: result.reason } : r) }),
  setIntroReady: ready => set(s => !ready || s.interview.completed ? s : { interview: { ...s.interview, completed: true } }),
  confirmMeetingAreas: (messageId, selected) => set(s => {
    const card = s.galpiMessages.find(m => m.id === messageId);
    if (card?.kind !== 'meetingAreaCheck' || card.confirmed) return s;
    const areas = [...new Set(selected.map(area => area.trim()).filter(Boolean))];
    if (!areas.length) return s;
    return confirmAreaCard(s, messageId, { ...savedCriteria(s), meetingAreas: areas });
  }),
  markGalpiRead: visibleIds => set(s => {
    if (visibleIds === undefined) return A.markGalpiRead(s, ctx());
    const read = readVisibleGalpiMessages(s, visibleIds);
    return read ? { galpiReadIds: read } : s;
  }),
  restoreGalpiRead: at => set(s => withRestoredGalpiRead(s, at)),
  chooseLetterCandidate: (letterId, candidateId) => set((s) => A.chooseLetterCandidate(s, letterId, candidateId)),
  saveLetterTaste: (letterId, draft) => {
    const privateLetterTaste = correctedLetterTaste(get(), letterId, draft, new Date());
    if (!privateLetterTaste) return false;
    set({ privateLetterTaste });
    return true;
  },
  changeOwnLetterStory: (letterId, storyId, change) => set(s => {
    const context = ctx();
    return updateOwnStory(s, letterId, storyId ?? context.newId(), change, context.now, storyId === null);
  }),
  allowProfileSharing: (id) => set(s => A.recordSharingConsent(s, id, 'me', ctx())),
  withdrawProfileSharing: (id) => set(s => ({
    letters: s.letters.map(l => l.id === id ? withdrawSharing(l, new Date()) : l),
  })),
  simulateOtherSharing: (id) => {
    if (__DEV__) set(s => A.recordSharingConsent(s, id, 'other', ctx()));
  },
  markLetterOpened: (letterId) => set((s) => ({
    letters: s.letters.map(letter => letter.id === letterId ? { ...letter, openedByMe: true } : letter),
  })),
  answerLetter: (letterId, answer, options) => set((s) => A.answerLetter(s, letterId, answer, ctx(),
    { ...options, member: s.galpiChatAccess === 'member' })),
  simulateMutualAccept: (letterId) => set((s) => A.simulateMutualAccept(s, letterId, ctx())),
  serverLetters: false,
  showServerLetters: value => set(s => ({ ...mergeServerLetters(s, value.letters), serverLetters: true,
    serverStanding: value.standing ?? null,
    settings: { ...s.settings, pauseLetters: value.paused, ...(value.standing ? { leadWithStory: value.standing.leadWithStory } : {}) } })),
  showServerLetter: value => set(s => mergeServerLetter(s, value)),
  showServerPause: paused => set(s => ({ settings: { ...s.settings, pauseLetters: paused } })),
  serverStanding: null,
  showServerStanding: value => set({ serverStanding: value }),
  showServerLead: on => set(s => ({ settings: { ...s.settings, leadWithStory: on } })),
  serverRooms: false,
  showServerRooms: (value, reads = {}) => set(s => {
    const merged = { connections: withRestoredRoomReads(mergeServerRooms(s, value.rooms).connections, reads), meetings: s.meetings };
    return { ...value.rooms.reduce((acc, room) => withServerAppointments(acc, room.id, room.appointments), merged), serverRooms: true };
  }),
  showServerRoom: value => set(s => mergeServerRoom(s, value)),
  showServerMessages: (roomId, messages, fetched) => set(s => appendServerMessages(s, roomId, messages, fetched)),
  showServerAppointments: (roomId, appointments) => set(s => withServerAppointments(s, roomId, appointments)),
  markServerAttendance: (appointmentId, attendance) => set(s => ({ meetings: withServerAttendance(s.meetings, appointmentId, attendance) })),
  showServerVisits: visits => set(s => ({ meetings: withServerVisits(s.meetings, visits) })),
  addPendingPersonMessage: (roomId, clientId, text) => set(s => addPendingMessage(s, roomId, clientId, text, new Date().toISOString())),
  failPersonMessage: (roomId, clientId) => set(s => failPendingMessage(s, roomId, clientId)),
  leaveConnection: connectionId => set(s => withoutConnection(s, connectionId)),
  simulatePartnerDecision: (letterId, choice) => {
    if (__DEV__) set(s => A.simulatePartnerDecision(s, letterId, choice, ctx()));
  },
  markCelebrated: (connectionId) => set((s) => A.markCelebrated(s, connectionId)),
  sendToPerson: (connectionId, text, proposal, target) => {
    const current = get();
    const next = A.sendToPerson(current, connectionId, text, ctx(), proposal, target);
    if (next === current) return false;
    set(next);
    return true;
  },
  acceptMeeting: (connectionId, messageId) => set(s => A.acceptMeeting(s, connectionId, messageId, ctx())),
  cancelMeeting: (connectionId, proposalId) => set(s => A.cancelMeeting(s, connectionId, proposalId, ctx())),
  declineMeeting: (connectionId, messageId) => set(s => A.declineMeeting(s, connectionId, messageId, ctx())),
  markPersonRead: (connectionId) => set((s) => A.markPersonRead(s, connectionId, ctx())),
  endConnection: connectionId => set(s => {
    const room = s.connections.find(c => c.id === connectionId);
    if (!room) return s;
    return A.endConnection(s, connectionId, new Date(), hasSafetyReport(s.reportReceipts, room) ? 'review' : 'me');
  }),
  reportFadedConversation: connectionId => set(s => {
    const room = s.connections.find(c => c.id === connectionId);
    if (!room || !fadeCheckDue(room, new Date())) return s;
    return A.endConnection(s, connectionId, new Date(), 'faded');
  }),
  keepWaitingForReply: connectionId => set(s => ({
    connections: s.connections.map(c => c.id === connectionId ? dismissFadeCheck(c) : c),
  })),
  windUp: () => set((s) => A.windUp(s)),
  pickTasteCard: (cardId, picked) => set((s) => A.pickTasteCard(s, cardId, picked)),
  answerLightIntro: (id, answer, reason) => set((s) => A.answerLightIntro(s, id, answer, ctx(), reason)),
  removeChapter: (chapterId) => set((s) => A.removeChapter(s, chapterId)),
  removeTasteRecord: id => set(s => ({ tasteCards: s.tasteCards.filter(card => card.id !== id || card.picked === null) })),
  setSetting: (key, value) => set(s => {
    if (s.settings[key] === value) return s;
    const next = A.setSetting(s, key, value);
    if (key !== 'pauseLetters') return next;
    // 스스로 멈춘 기간은 기다린 날에서 뺀다 (컨셉 v2 3.5)
    const at = new Date().toISOString();
    const letterPauses = value ? [...s.letterPauses, { from: at }] : s.letterPauses.map(p => p.to ? p : { ...p, to: at });
    const first = !value && !s.letters.length && s.galpiMessages.some(m => m.kind === 'firstIntroReady');
    return { ...next, letterPauses, introductionRequest: first ? introductionRequest('first') : null };
  }),
}));

/** 계정 경계에서는 선택 필드와 개발용 시나리오까지 포함해 직전 사용자의 메모리 상태를 버린다. */
export function resetAccountState() {
  useAppStore.setState({ ...useAppStore.getInitialState(), ...SCENARIOS[INITIAL](new Date()) }, true);
}
