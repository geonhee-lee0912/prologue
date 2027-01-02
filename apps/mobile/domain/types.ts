/**
 * 앱 도메인 타입 — mock 단계.
 * 화면용 뷰 모델이다. 서버 응답 DTO 로 그대로 쓰지 않는다 — DTO 는 packages/shared 에 따로 정의한다 (CLAUDE.md 5장).
 * 서버 계약: 고르기 전에는 이야기 한 줄만 보낸다(후보의 이름·사진·조건 없이). 고른 뒤에는 고른 사람의 프로필만 보낸다.
 * 넘긴 이유(passReason)는 쓰기 전용이라 어떤 응답에도 담지 않는다 — 본인 것도 (CLAUDE.md 10.2, 7.3).
 * 끝난 연결의 사진과 이미 답한 가벼운 소개는 다시 보내지 않는다.
 * 출처: docs/superpowers/specs/2026-10-10-서비스-구성-위계-design.md
 */

import type { GalpiQuickReplyDto } from '@prologue/shared';

/** 갈피 표정 9종 — 표정 시트(r3) 순서. 이모티콘으로도 쓴다 (IA 3.5) */
export type Expression =
  | 'welcome'
  | 'wave'
  | 'curious'
  | 'thinking'
  | 'worried'
  | 'comfort'
  | 'shy'
  | 'proud'
  | 'sleepy';

export const EXPRESSIONS: readonly Expression[] = [
  'welcome',
  'wave',
  'curious',
  'thinking',
  'worried',
  'comfort',
  'shy',
  'proud',
  'sleepy',
];

/** 편지 후보의 이야기 한 줄 — 사진·신원 없음 (IA 4.1) */
export interface StoryCandidate {
  id: string;
  storyLine: string;
  introductionReason?: string;
}

/** 고른 후보에게서만 열리는 편지 본문 */
export interface LetterProfile {
  name: string;
  selfIntroduction?: string;
  /** mock 은 null → 자리표시 */
  photoUri: string | null;
  additionalPhotoUris?: string[];
  age: number;
  /** 생활권 */
  area: string;
  /** 실용 정보 */
  practical: string[];
  /** 신뢰 배지 */
  badges: string[];
  /** 본인이 허락한 조건 정보만 (하드룰 8) */
  allowedConditions: string[];
  /** 인증하고 공개를 고른 조건 한 줄씩 — 단계와 인증한 연·월 (컨셉 v2 6장) */
  verifiedConditions?: string[];
  /** 공개하지 않았지만 내 필터에 맞는다고 갈피가 확인했다 — 숫자 없이 사실만 보인다 (컨셉 v2 6장) */
  conditionsConfirmed?: boolean;
  /** 상대가 이야기를 사진보다 먼저 보여 주기로 했다 (컨셉 v2 3.5 ②) */
  leadWithStory?: boolean;
  /** 본인이 소개 편지에 쓰도록 확인한 이야기 문단만 담는다. */
  approvedStoryParagraphs?: string[];
  /** 소개에 써도 좋다고 본인이 확인한 가치관과 그 맥락. 대화 원문은 담지 않는다. */
  approvedValues?: { title: string; story: string }[];
  /** "왜 이 분인가" */
  why: string;
}

export type LetterStatus =
  | 'choosing' // 후보 둘 중 고르는 중
  | 'open' // 익명 소개 이유를 열람
  | 'sharingRequested' // 내가 이번 상대에게만 프로필 공개를 허락
  | 'profileOpen' // 양쪽 공개 동의 후 편지 열람
  | 'acceptedWaiting' // 내가 수락, 상대 답 대기
  | 'connected' // 서로 수락
  | 'passed' // 내가 넘김
  | 'partnerDeclined' // 상대가 직접 넘김. 이유를 받지 않는다
  | 'expired'; // 답 없이 만료, 또는 상대 쪽 만료

export interface Letter {
  id: string;
  blockedByMe?: boolean;
  /** 서버 계정 — 이 편지로 연결한 대화가 끝났다(나가서 대화방이 없어도 "닫힌 편지") */
  chatEnded?: true;
  /** 1~2명 */
  candidates: StoryCandidate[];
  chosenCandidateId: string | null;
  /** 대표 사진은 letterStampPhoto(), 상호 동의 후 전체 프로필은 revealedProfile()로 열람한다. */
  profiles: Record<string, LetterProfile>;
  status: LetterStatus;
  otherAgreedToShare?: boolean;
  /** 연결권으로 수락했을 때 예약한 연결권. 구독자가 무료로 수락하면 비어 있다 */
  reservedTicketId?: string;
  openedByMe?: boolean;
  sentAt: string;
  expiresAt: string;
  /** 서고에만 남는다 (하드룰 2) */
  passReason?: string;
}

/** 가벼운 소개 — 사진 중심, 한 장씩 (IA 4.1~4.3) */
export interface LightIntro {
  id: string;
  name: string;
  photoUri: string | null;
  age: number;
  area: string;
  oneLine: string;
  status: 'new' | 'accepted' | 'passed';
  expiresAt: string;
  /** 서고에만 남는다 */
  passReason?: string;
}

export type GalpiMessage =
  /**
   * quickReply: 갈피가 말과 함께 건넨 버튼 — 선택지·조건 정보 허락·실용 정보·말 놓기·구독 이야기 (에이전트 설계 8·12장)
   */
  | { id: string; kind: 'text'; from: 'galpi' | 'me'; text: string; at: string; followsLetterId?: string; quickReply?: GalpiQuickReplyDto }
  | { id: string; kind: 'meetingFollowup'; from: 'galpi'; text: string; at: string; meetingKey: string; stage: 'attendance' | 'reflection' | 'criterion' | 'closed' }
  | { id: string; kind: 'meetingAreaCheck'; from: 'galpi'; areas: string[]; confirmed: boolean; at: string }
  | { id: string; kind: 'firstIntroReady'; from: 'galpi'; at: string }
  | { id: string; kind: 'emoticon'; from: 'galpi'; expression: Expression; at: string }
  | { id: string; kind: 'letter'; from: 'galpi'; letterId: string; at: string; receivedFor?: string }
  | { id: string; kind: 'profileShared'; from: 'galpi'; letterId: string; at: string }
  | { id: string; kind: 'lightIntroInvite'; from: 'galpi'; at: string }
  /** 갈피의 구독 권유 — trial: 편지가 왔을 때 체험이 있다고, continue: 체험 끝나기 하루 전 이어 갈지 (컨셉 v2 5.2·5.4) */
  /** 편지 없이 오래 기다렸을 때 갈피가 사실을 알린다. 구독자는 기다림 보상으로 늘어난 기간을 함께 (컨셉 v2 3.5) */
  /** 연속으로 넘겨졌을 때 갈피가 먼저 묻는 도움. 아니라고 하면 멈춘다 (컨셉 v2 3.5·3.6) */
  | { id: string; kind: 'passHelp'; from: 'galpi'; at: string; answer?: 'yes' | 'no' }
  /**
   * 갈피가 대화에서 소식 질문 하나를 묻는다. 답한 뒤 소식에도 익명으로 올릴지 묻고,
   * 처음 묻는 자리(askConsent)에서는 "소식에 쓴 답도 갈피가 읽는다"를 알리고 끌 수 있게 한다 (컨셉 v2 7장)
   */
  | { id: string; kind: 'newsQuestion'; from: 'galpi'; at: string; questionId: string; askConsent?: boolean; answer?: string; share?: 'posted' | 'kept' }
  | { id: string; kind: 'waitingNote'; from: 'galpi'; at: string; rewardUntil?: string }
  | { id: string; kind: 'subscriptionOffer'; from: 'galpi'; offer: 'trial' | 'continue'; at: string; answer?: 'accepted' | 'later' | 'mute' };

export interface MeetingDetails {
  when: string;
  place: string;
  address?: string;
  venueId?: string;
}

export interface PersonMessage {
  meetingProposal?: MeetingDetails & { status?: 'confirmed' | 'replaced' | 'cancelled' | 'declined'; replyTo?: string; revisionOf?: string };
  id: string;
  from: 'me' | 'them' | 'system';
  text: string;
  at: string;
  /** 서버 대화방에서 내가 보낸 말의 보낼 번호 — 다시 보내도 한 통 */
  clientId?: string;
  /** 서버 대화방의 약속 카드 — 그 약속 번호. 카드의 상태는 대화방이 준 약속 목록으로 씌운다 */
  appointmentId?: string;
  /** 서버로 보내는 중 · 보내지 못함 (이 기기에만) */
  sending?: true;
  failed?: true;
}

/** 서로 수락한 사람과의 대화 (IA 6장) */
export interface Connection {
  id: string;
  blockedByMe?: boolean;
  name: string;
  photoUri: string | null;
  /** 현재 사용자가 받은 편지 */
  letterId: string;
  connectedAt?: string;
  ended: boolean;
  endedAt?: string;
  /** faded: 대화 성립 뒤 상대가 말없이 사라졌다고 내가 알려 끝냈다 (컨셉 v2 4.2 ④). closed: 서버 대화방이 그 밖의 까닭으로 끝남(까닭은 보이지 않는다) */
  endKind?: 'me' | 'them' | 'review' | 'faded' | 'closed';
  /** "끝났는지 알려 주기"에 "더 기다릴게요"를 고른 내 마지막 메시지 */
  fadeCheckDismissedFor?: string;
  /** "서로 수락" 카드를 한 번 보여줬는지 */
  celebrated: boolean;
  messages: PersonMessage[];
  /** 서버 대화방: 몇 초마다 받기로 마지막에 받은 메시지 — 다음 받기는 이 뒤부터. 보내기 응답은 옮기지 않는다 */
  fetchedUpTo?: string;
  /** 안 읽은 수는 나에게만 (하드룰 6) */
  lastReadAt: string | null;
}

export interface Meeting {
  proposalId?: string;
  place?: string;
  address?: string;
  venueId?: string;
  /** 서버가 연결해 준 약속에만 있다. 로컬 제안 ID를 운영 후기 키로 쓰지 않는다. */
  reviewAppointmentId?: string;
  connectionId: string;
  date: string;
  feedbackGiven: boolean;
  /** noShow: 상대가 나오지 않았다 — 상대의 노쇼로 센다 (컨셉 v2 4.4) */
  attendance?: 'met' | 'postponed' | 'notMet' | 'noShow' | 'declined';
  feedbackSkipped?: boolean;
  suggestedCriterion?: import('./meeting-feedback').FeedbackKey;
  feedbackCriterion?: import('./meeting-feedback').FeedbackCriterion;
  /** 갈피가 대화방에서 이 만남을 물어본 때. 답이 없어도 다시 묻지 않는다 (갈피 문서 3.6 ③) */
  askedAt?: string;
}

/** 책장의 한 장 (IA 3.7) */
export interface Chapter {
  id: string;
  title: string;
  addedAt: string;
}

/** 하루 한 번, 사람이 아니라 장면을 둘 중 하나 고른다 (IA 7장) */
export interface TasteCard {
  id: string;
  /** localDateKey */
  date: string;
  options: [string, string];
  picked: 0 | 1 | null;
}

/** 여정의 순간에만 생기는 기념품. 돈·포인트로 살 수 없다 (IA 3.7) */
export interface Keepsake {
  id: string;
  kind: 'firstLetter' | 'firstConnection' | 'firstMeeting';
  at: string;
}

/** 내 편지 미리보기에 쓰는 내 정보 */
export interface MyProfile {
  selfIntroduction?: string;
  age: number;
  /** 본인인증에서 받은 성별. 아직 모르면 비워 둔다 */
  gender?: 'male' | 'female';
  area: string;
  practical: string[];
  badges: string[];
  allowedConditions: string[];
}

export interface OwnStoryVersion {
  text: string;
  state: 'suggested' | 'approved' | 'omitted';
}

/** 수신한 프로필과 분리된 작성자 전용 초안. */
export interface OwnLetterStory extends OwnStoryVersion {
  id: string;
  previous?: OwnStoryVersion;
}

export interface AppState {
  /** 가상 회원 전용. 표시 이름·사진에서 회원 신원이나 성별을 추정하지 않는다. */
  localIntroductionViewer?: 'reader' | 'b' | 'c';
  localIntroductionPool?: 'standard' | 'oneSided';
  tickets: import('@prologue/shared').ConnectionTicket[];
  userName: string;
  firstRunDone: boolean;
  /** step = 지금까지 지난 질문 수 */
  interview: { step: number; completed: boolean };
  galpiMessages: GalpiMessage[];
  galpiLastReadAt: string | null;
  /** 같은 시각에 온 답장도 실제 화면에 보인 항목만 읽음 처리한다. */
  galpiReadIds?: string[];
  letters: Letter[];
  ownLetterStories?: Record<string, OwnLetterStory[]>;
  privateLetterTaste?: import('./letter-taste').PrivateLetterTaste;
  lightIntros: LightIntro[];
  connections: Connection[];
  meetings: Meeting[];
  chapters: Chapter[];
  tasteCards: TasteCard[];
  keepsakes: Keepsake[];
  /** 반응을 바꾸는 데만 쓴다. 화면에 숫자로 보이지 않는다 */
  windCount: number;
  lastVisitAt: string | null;
  /** 이번에 열기 전의 마지막 방문 — "오랜만에 옴" 판단용 */
  previousVisitAt: string | null;
  /** 편지를 쓸지 고민 중 신호 (IA 9장) */
  considering: { hint: string } | null;
  /** 갈피가 만남 이야기를 물어본 연결 */
  askingMeetingFeedback: string | null;
  /** 갈피가 대화방에서 먼저 건넨 말 — 하루(localDateKey)에 몇 번 */
  galpiOpeners: { date: string; count: number };
  /** 서고에 이야기를 남긴 분 수 (대기 카운터) */
  archiveCount: number;
  me: MyProfile;
  /** leadWithStory: 상대에게 가는 편지에서 맞는 이유와 이야기를 사진보다 앞에 둔다 — 본인이 켜는 설정 (컨셉 v2 3.5, 운영자 결정 12-05) */
  /** newsToGalpi: 소식에 쓴 답을 갈피도 읽는지. 정하지 않았으면 켬 (컨셉 v2 7장) */
  /** peopleAlerts: 사람이 보낸 메시지와 약속 확정·변경 알림. 정하지 않았으면 켬. 실제 발송은 서버 푸시 연결 때 (운영자 결정 2026-12-11) */
  settings: { lightIntroExposure: boolean; pauseLetters: boolean; leadWithStory?: boolean; newsToGalpi?: boolean; peopleAlerts?: boolean };
  /** 스스로 소개를 멈춘 기간 — 기다린 날에서 뺀다 (컨셉 v2 3.5) */
  letterPauses: { from: string; to?: string }[];
  /** 내 조건 정보 세 겹 — 인증·필터·공개 (컨셉 v2 6장) */
  conditions: import('./conditions').MyConditions;
  /** 출시 전 모이는 기간 — progress는 운영자가 넣는 진행률(%), openedAt이 null이면 아직 소개가 열리지 않았다 (컨셉 v2 8장) */
  launch: { progress: number; openedAt: string | null };
  /** 내 만남에 대해 상대가 "나오지 않았다"고 알린 기록 — 서버가 내려 준다. 화면에는 누가·언제·몇 번인지 보이지 않는다 */
  noShowReports: { partnerId: string; at: string }[];
  /** 노쇼 알림에 대한 내 소명. 사람이 읽고 판단한다 */
  noShowAppeal: { triggeredAt: number; at: string; text: string; status: 'reviewing' | 'accepted' | 'rejected'; decidedAt?: string } | null;
}
