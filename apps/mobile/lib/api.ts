/**
 * 백엔드 API 클라이언트 (얇은 fetch 래퍼).
 *
 * 응답 규약:
 *  성공: { data: T }
 *  실패: { error: { code, message, details? } }  → ApiError 로 throw
 */

import type { AppointmentResultDto, DeclineAppointmentInput, GalpiMemoryDto, GalpiStatusDto, GalpiTurnResultDto, InquiryInput, IntroductionStandingDto, LetterAnswerInput, LetterDto, LettersDto, LetterStoryChangeInput, OwnVenueVisitsDto, PersonMessageDto, ProposeAppointmentInput, RoomDto, RoomMessagesDto, RoomReportInput, RoomsDto, SendPersonMessageInput, SignedInInquiryKind, SignupProfile, VenueFeedbackInput, VenueRecommendationSummary } from '@prologue/shared';
import type { IntroductionCriteria } from '../domain/introduction-criteria';
import type { SocialCredential } from './social-auth';

const BASE_URL = process.env.EXPO_PUBLIC_API_BASE_URL ?? 'http://localhost:3001/api/v1';
/** API 주소 — 서버가 API 경로로 준 것(편지 사진)을 앱에서 열 때 */
export const API_BASE_URL = BASE_URL;

export class ApiError extends Error {
  constructor(
    public readonly code: string,
    message: string,
    public readonly status: number,
    /** 서버가 덧붙인 내용 — 예: 프로필 검사에서 빠진 항목 { issues } */
    public readonly details?: unknown,
  ) {
    super(message);
  }
}

export function sessionReadFailure(error: unknown): 'expired' | 'error' {
  return error instanceof ApiError && error.status === 401 ? 'expired' : 'error';
}

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  isNewUser: boolean;
  identityVerified: boolean;
  nextStep: OnboardingStep;
}

export interface ConsentItem {
  type: string;
  required: boolean;
  agreed: boolean;
  version: string;
}

export type IdentitySummary = { gender: 'male' | 'female' | null; age: number | null };
/** identity — 본인인증에서 받은 성별과 서버가 센 만 나이 (새 기기에서 나이·성별을 되살린다) */
export type BasicProfileView = SignupProfile & { photoIds: string[]; identity: IdentitySummary };
export interface SaveBasicProfileBody {
  profile: Omit<SignupProfile, 'photos'>;
  photoIds: string[];
  religionConsent: boolean;
  politicalViewConsent: boolean;
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE_URL}${path}`, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...(init.headers ?? {}) },
  });
  const body = (await res.json().catch(() => null)) as
    | { data?: T; error?: { code: string; message: string; details?: unknown } }
    | null;

  if (!res.ok) {
    const code = body?.error?.code ?? 'UNKNOWN';
    const message = body?.error?.message ?? `HTTP ${res.status}`;
    throw new ApiError(code, message, res.status, body?.error?.details);
  }
  return body?.data as T;
}

export const api = {
  /** 내 장소 후기 자리 — 예시 장소에서 만났다고 답한 약속 (약속과 만남 리뷰 12-21) */
  myVenueVisits(token: string) {
    return request<OwnVenueVisitsDto>('/me/venue-visits', { headers: { Authorization: 'Bearer ' + token } });
  },
  myVenueFeedback(token: string, appointmentId: string, signal?: AbortSignal) {
    return request<VenueFeedbackInput | null>('/appointments/' + encodeURIComponent(appointmentId) + '/venue-feedback',
      { headers: { Authorization: 'Bearer ' + token }, signal });
  },
  saveVenueFeedback(token: string, appointmentId: string, input: VenueFeedbackInput | null) {
    return request<unknown>('/appointments/' + encodeURIComponent(appointmentId) + '/venue-feedback', {
      method: input ? 'PUT' : 'DELETE', headers: { Authorization: 'Bearer ' + token },
      ...(input ? { body: JSON.stringify(input) } : {}),
    });
  },
  venueFeedbackSummary(token: string, venueId: string, signal?: AbortSignal) {
    return request<VenueRecommendationSummary | null>('/venues/' + encodeURIComponent(venueId) + '/feedback-summary',
      { headers: { Authorization: 'Bearer ' + token }, signal });
  },
  /** 가입 시작 — 카카오·Apple 로 시작하면 그 계정을, 비우면 휴대폰 가입 (가입 연결 설계 6.1) */
  identityStart(credential?: SocialCredential) {
    return request<{ sessionId: string; redirectUrl: string }>('/auth/identity/start', {
      method: 'POST',
      body: JSON.stringify(credential ? { provider: credential.provider, token: credential.token } : {}),
    });
  },
  /** 본인인증 결과(callbackToken)를 넘겨 가입을 끝낸다 — 같은 세션으로 다시 물어도 같은 계정이 온다 */
  identityComplete(sessionId: string, callbackToken: string, consents: ConsentItem[]) {
    return request<AuthResponse>('/auth/identity/complete', {
      method: 'POST',
      body: JSON.stringify({ sessionId, callbackToken, consents }),
    });
  },
  /** 접근 토큰 새로 받기 — 갱신 토큰은 돌려 쓰지 않고 새것으로 바뀐다 */
  refreshTokens(refreshToken: string) {
    return request<{ accessToken: string; refreshToken: string }>('/auth/refresh', {
      method: 'POST',
      body: JSON.stringify({ refreshToken }),
    });
  },
  loginApple(appleIdentityToken: string) {
    return request<AuthResponse>('/auth/login/apple', {
      method: 'POST',
      body: JSON.stringify({ appleIdentityToken }),
    });
  },
  /** 내 기본 프로필 — 본인이 적은 칸과 사진(순서대로) */
  getBasicProfile(token: string, signal?: AbortSignal) {
    return request<BasicProfileView>('/me/basic-profile', { headers: { Authorization: `Bearer ${token}` }, signal });
  },
  /** 기본 프로필 저장 — 필수 항목이 다 차면 가입이 끝난다 */
  saveBasicProfile(token: string, body: SaveBasicProfileBody) {
    return request<BasicProfileView & { nextStep: OnboardingStep }>('/me/basic-profile', {
      method: 'PUT', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body),
    });
  },
  saveIntroductionCriteria(token: string, body: IntroductionCriteria) {
    return request<{ saved: true }>('/me/introduction-criteria', {
      method: 'PUT', headers: { Authorization: `Bearer ${token}` }, body: JSON.stringify(body),
    });
  },
  loginOtpSend(phoneNumber: string) {
    return request<{ sentAt: string }>('/auth/login/otp/send', {
      method: 'POST',
      body: JSON.stringify({ phoneNumber }),
    });
  },
  loginOtpVerify(phoneNumber: string, code: string) {
    return request<AuthResponse>('/auth/login/otp/verify', {
      method: 'POST',
      body: JSON.stringify({ phoneNumber, code }),
    });
  },
  loginKakao(kakaoAccessToken: string) {
    return request<AuthResponse>('/auth/login/kakao', {
      method: 'POST',
      body: JSON.stringify({ kakaoAccessToken }),
    });
  },
  logout(accessToken: string) {
    return request<{ revokedCount: number }>('/auth/logout', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },
  // === 편지 (소개 엔진과 편지 설계 6장) ===
  /** 내 편지 — 열린·연결된 편지와 닫힌 지 하루 안의 편지(닫힘만), 소개 쉬기 */
  letters(accessToken: string) {
    return request<LettersDto>('/letters', { headers: { Authorization: `Bearer ${accessToken}` } });
  },
  /** 이번 상대에게만 프로필 공개 허락 */
  letterShare(accessToken: string, letterId: string) {
    return request<LetterDto>(`/letters/${encodeURIComponent(letterId)}/sharing`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },
  /** 편지에 담길 내 이야기 — 확인·빼기·되돌리기 */
  letterStory(accessToken: string, letterId: string, storyId: string, change: LetterStoryChangeInput) {
    return request<LetterDto>(`/letters/${encodeURIComponent(letterId)}/stories/${encodeURIComponent(storyId)}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(change),
    });
  },
  /** 수락·넘기기. 넘긴 이유는 갈피에게만 간다 */
  letterAnswer(accessToken: string, letterId: string, input: LetterAnswerInput) {
    return request<LetterDto>(`/letters/${encodeURIComponent(letterId)}/answer`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(input),
    });
  },
  /** 편지 상대 차단 — 편지 번호로. 편지는 양쪽 모두 닫힌다 */
  letterBlock(accessToken: string, letterId: string) {
    return request<LetterDto>(`/letters/${encodeURIComponent(letterId)}/block`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },
  /** 소개 쉬기 켜기·끄기 */
  lettersPause(accessToken: string, paused: boolean) {
    return request<{ paused: boolean }>('/letters/pause', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ paused }),
    });
  },
  /** 만남에 관한 안내에 사정 보내기 — 한 번. 돌아오는 것은 내 소개 상태 */
  noShowAppeal(accessToken: string, text: string) {
    return request<IntroductionStandingDto>('/letters/no-show-appeal', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ text }),
    });
  },
  /** 상대에게 가는 편지에서 이야기 먼저 보여 주기 */
  leadWithStory(accessToken: string, on: boolean) {
    return request<{ leadWithStory: boolean }>('/letters/lead-with-story', {
      method: 'PUT',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ on }),
    });
  },
  // === 사람 대화방 (사람과의 대화 설계 6·7장) — 대화방 번호는 편지 번호 ===
  /** 내 대화방 — 진행 중과 끝난 대화(나간 것·끊긴 것 빼고) */
  rooms(accessToken: string) {
    return request<RoomsDto>('/rooms', { headers: { Authorization: `Bearer ${accessToken}` } });
  },
  /** 메시지 — after 를 주면 그 뒤의 것만 */
  roomMessages(accessToken: string, roomId: string, after?: string) {
    const query = after ? `?after=${encodeURIComponent(after)}` : '';
    return request<RoomMessagesDto>(`/rooms/${encodeURIComponent(roomId)}/messages${query}`, { headers: { Authorization: `Bearer ${accessToken}` } });
  },
  /** 보내기 — 같은 보낼 번호로 다시 보내도 한 통 */
  roomSend(accessToken: string, roomId: string, input: SendPersonMessageInput) {
    return request<PersonMessageDto>(`/rooms/${encodeURIComponent(roomId)}/messages`, {
      method: 'POST', headers: { Authorization: `Bearer ${accessToken}` }, body: JSON.stringify(input),
    });
  },
  /** 정중히 끝내기 */
  roomEnd(accessToken: string, roomId: string) {
    return request<RoomDto>(`/rooms/${encodeURIComponent(roomId)}/end`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } });
  },
  /** 끝났어요 알리기 */
  roomFaded(accessToken: string, roomId: string) {
    return request<RoomDto>(`/rooms/${encodeURIComponent(roomId)}/faded`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } });
  },
  /** 나가기 — 끝난 대화를 내 목록에서만 */
  roomLeave(accessToken: string, roomId: string) {
    return request<void>(`/rooms/${encodeURIComponent(roomId)}/leave`, { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` } });
  },
  /** 신고 — 상대는 서버가 찾는다 */
  roomReport(accessToken: string, roomId: string, input: RoomReportInput) {
    return request<void>(`/rooms/${encodeURIComponent(roomId)}/report`, {
      method: 'POST', headers: { Authorization: `Bearer ${accessToken}` }, body: JSON.stringify(input),
    });
  },
  /** 약속 보내기 — 새 제안·내 제안 고치기·다른 날 제안. 같은 보낼 번호면 한 장 (약속과 만남 설계 7장) */
  roomPropose(accessToken: string, roomId: string, input: ProposeAppointmentInput) {
    return request<AppointmentResultDto>(`/rooms/${encodeURIComponent(roomId)}/appointments`, {
      method: 'POST', headers: { Authorization: `Bearer ${accessToken}` }, body: JSON.stringify(input),
    });
  },
  roomAccept(accessToken: string, roomId: string, appointmentId: string) {
    return request<AppointmentResultDto>(`/rooms/${encodeURIComponent(roomId)}/appointments/${encodeURIComponent(appointmentId)}/accept`, {
      method: 'POST', headers: { Authorization: `Bearer ${accessToken}` },
    });
  },
  roomDecline(accessToken: string, roomId: string, appointmentId: string, input: DeclineAppointmentInput) {
    return request<AppointmentResultDto>(`/rooms/${encodeURIComponent(roomId)}/appointments/${encodeURIComponent(appointmentId)}/decline`, {
      method: 'POST', headers: { Authorization: `Bearer ${accessToken}` }, body: JSON.stringify(input),
    });
  },
  roomCancel(accessToken: string, roomId: string, appointmentId: string) {
    return request<AppointmentResultDto>(`/rooms/${encodeURIComponent(roomId)}/appointments/${encodeURIComponent(appointmentId)}/cancel`, {
      method: 'POST', headers: { Authorization: `Bearer ${accessToken}` },
    });
  },
  // === 문의 ===
  sendInquiry(accessToken: string, kind: SignedInInquiryKind, input: InquiryInput) {
    return request<void>('/inquiries', { method: 'POST', headers: { Authorization: `Bearer ${accessToken}` }, body: JSON.stringify({ kind, ...input }) });
  },
  /** 로그인하지 못한 사람 — 로그인을 거절하면서 받은 확인표로 */
  sendSignedOutInquiry(pass: string, input: InquiryInput) {
    return request<void>('/inquiries/signed-out', { method: 'POST', body: JSON.stringify({ pass, ...input }) });
  },
  // === 갈피 ===
  /** 첫 만남 — 처음 한 번만 첫 인사를 놓고, 다시 부르면 최근 대화를 돌려준다 */
  galpiStart(accessToken: string) {
    return request<GalpiTurnResultDto>('/galpi/start', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },
  /** 갈피에게 말하기 — 내 말과 상태만 돌려준다. 갈피의 답은 텀 뒤에 galpiAfter 로 가져온다. 같은 clientId 는 한 번만 저장된다 */
  galpiSend(accessToken: string, input: { text: string; clientId: string; skipped?: boolean }) {
    return request<GalpiTurnResultDto>('/galpi/messages', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(input),
    });
  },
  /** 갈피가 건넨 버튼에 답하기 — 선택지면 고른 말과 상태, 그 밖에는 내 말과 갈피의 받는 말. 이미 답했으면 409 */
  galpiAnswer(accessToken: string, messageId: string, key: string) {
    return request<GalpiTurnResultDto>(`/galpi/messages/${encodeURIComponent(messageId)}/answer`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ key }),
    });
  },
  /** 그 말 뒤에 온 갈피 대화 */
  galpiAfter(accessToken: string, after: string) {
    return request<GalpiTurnResultDto>(`/galpi/messages?after=${encodeURIComponent(after)}`, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },
  /** 입력 상태와 갈피가 답을 쓰는 중인지 */
  galpiStatus(accessToken: string) {
    return request<GalpiStatusDto>('/galpi/status', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },
  /** 갈피가 기억하는 것 — 보이는 장의 문장만 */
  galpiMemories(accessToken: string) {
    return request<GalpiMemoryDto[]>('/galpi/memories', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },
  /** 기억 빼기 — 그 문장과 근거가 된 내 대화 말을 지운다. 204 빈 본문 */
  galpiForget(accessToken: string, id: string) {
    return request<null>(`/galpi/memories/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },
  me(accessToken: string) {
    return request<{ userId: string; email?: string; phone?: string; role: string }>('/me', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },

  // === 프로필 ===
  getMyProfile(accessToken: string, signal?: AbortSignal) {
    return request<ProfileResponse>('/me/profile', {
      signal,
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },
  updateMyProfile(accessToken: string, dto: ProfilePatch, signal?: AbortSignal) {
    return request<ProfileResponse>('/me/profile', {
      signal,
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(dto),
    });
  },

  // === 사진 ===
  listPhotos(accessToken: string) {
    return request<PhotoView[]>('/me/photos', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },
  async uploadPhoto(
    accessToken: string,
    asset: { uri: string; mimeType?: string; fileName?: string; file?: File },
    photoType?: 'main' | 'daily' | 'hobby',
  ): Promise<PhotoView> {
    const formData = new FormData();
    if (asset.file) {
      // Web: 실제 File 객체
      formData.append('file', asset.file);
    } else {
      // Native: { uri, type, name } 형태
      formData.append('file', {
        uri: asset.uri,
        type: asset.mimeType ?? 'image/jpeg',
        name: asset.fileName ?? `photo-${Date.now()}.jpg`,
      } as unknown as Blob);
    }
    if (photoType) formData.append('photoType', photoType);

    const res = await fetch(`${BASE_URL}/me/photos`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: formData,
    });
    const body = (await res.json().catch(() => null)) as
      | { data?: PhotoView; error?: { code: string; message: string } }
      | null;
    if (!res.ok) {
      throw new ApiError(
        body?.error?.code ?? 'UNKNOWN',
        body?.error?.message ?? `HTTP ${res.status}`,
        res.status,
      );
    }
    return body!.data!;
  },
  deletePhoto(accessToken: string, photoId: string) {
    return request<{ deleted: true }>(`/me/photos/${photoId}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },
  setMainPhoto(accessToken: string, photoId: string) {
    return request<PhotoView[]>(`/me/photos/${photoId}/main`, {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },

  // === 얼굴 인증 (FR-B02) ===
  getVerification(accessToken: string) {
    return request<VerificationStatus>('/me/verification', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },
  async verifyFace(
    accessToken: string,
    asset: { uri: string; mimeType?: string; fileName?: string; file?: File },
  ): Promise<FaceVerificationResult> {
    const formData = new FormData();
    if (asset.file) {
      formData.append('selfie', asset.file);
    } else {
      formData.append('selfie', {
        uri: asset.uri,
        type: asset.mimeType ?? 'image/jpeg',
        name: asset.fileName ?? `selfie-${Date.now()}.jpg`,
      } as unknown as Blob);
    }
    const res = await fetch(`${BASE_URL}/me/verification/face`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: formData,
    });
    const body = (await res.json().catch(() => null)) as
      | { data?: FaceVerificationResult; error?: { code: string; message: string } }
      | null;
    if (!res.ok) {
      throw new ApiError(
        body?.error?.code ?? 'UNKNOWN',
        body?.error?.message ?? `HTTP ${res.status}`,
        res.status,
      );
    }
    return body!.data!;
  },

  // === 추천 (FR-D) ===
  getOnboardingStatus(accessToken: string, signal?: AbortSignal) {
    return request<OnboardingStatus>('/me/onboarding-status', {
      signal,
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },
  saveRelationshipPreference(accessToken: string, payload: RelationshipPreferenceInput) {
    return request<{ nextStep: OnboardingStep }>('/me/relationship-preference', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(payload),
    });
  },
  agreeMannerPledge(accessToken: string, version: string) {
    return request<{ nextStep: OnboardingStep }>('/me/manner-pledge', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ agreed: true, version }),
    });
  },
  agreeSinglePledge(accessToken: string, version: string) {
    return request<{ nextStep: OnboardingStep }>('/me/single-pledge', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ agreed: true, version }),
    });
  },

  // === 마이페이지 (FR-J) ===
  getMeSummary(accessToken: string) {
    return request<MeSummary>('/me/summary', {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },
  getMyVerifications(accessToken: string, signal?: AbortSignal) {
    return request<MyVerifications>('/me/verifications', {
      headers: { Authorization: `Bearer ${accessToken}` },
      signal,
    });
  },
  withdrawAccount(accessToken: string) {
    return request<{ withdrawn: true }>('/me/account', {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${accessToken}` },
    });
  },

  // === 안전 (FR-H) ===
  createReport(
    accessToken: string,
    payload: {
      targetUserId: string;
      reportType: string;
      description?: string;
      conversationId?: string;
      messageId?: string;
    },
  ) {
    return request<{ id: string }>('/reports', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify(payload),
    });
  },
  createBlock(accessToken: string, blockedId: string) {
    return request<{ id: string }>('/blocks', {
      method: 'POST',
      headers: { Authorization: `Bearer ${accessToken}` },
      body: JSON.stringify({ blockedId }),
    });
  },
};

// ============== 프로필 타입 ==============

export interface AnswerItem {
  category: 'story' | 'relationship';
  questionKey: string;
  answer: string;
}

export interface PreferenceData {
  intent:
    | 'serious_long_term'
    | 'natural_dating'
    | 'open_to_marriage'
    | 'casual_meeting'
    | 'friendship_first';
  pace: 'slow' | 'moderate' | 'fast';
  contactFrequency: 'low' | 'medium' | 'high';
  extra?: Record<string, unknown> | null;
}

export interface ProfileResponse {
  user: {
    region1: string;
    region2: string | null;
    targetGender: string;
    gender: string;
    birthYear: number;
  };
  profile: {
    jobCategory: string | null;
    intro: string | null;
    lifestyleTags: string[];
  } | null;
  answers: AnswerItem[];
  preference: PreferenceData | null;
  completion: number;
}

export interface ProfilePatch {
  region1?: string;
  region2?: string;
  targetGender?: 'male' | 'female';
  jobCategory?: string;
  intro?: string;
  lifestyleTags?: string[];
  answers?: AnswerItem[];
  preference?: PreferenceData;
}

export interface PhotoView {
  id: string;
  photoType: 'main' | 'daily' | 'hobby';
  isMain: boolean;
  reviewStatus: string;
  moderationFlags: string[];
  signedUrl: string | null;
  createdAt: string;
}

export interface VerificationStatus {
  identityVerified: boolean;
  faceMatchStatus: 'not_submitted' | 'pending' | 'verified' | 'rejected';
  faceVerifiedAt: string | null;
  faceConfidence: number | null;
}

export interface FaceVerificationResult {
  matched: boolean;
  confidence: number;
  faceMatchStatus: 'verified' | 'rejected' | 'pending';
}

// ============== 온보딩 (FR-B03~B06) ==============

export type { OnboardingStep } from '@prologue/shared';
import type { OnboardingStep } from '@prologue/shared';

export interface OnboardingStatus {
  identityVerified: boolean;
  basicProfileComplete: boolean;
  nextStep: OnboardingStep;
}

export type RelationshipIntent =
  | 'serious_long_term'
  | 'natural_dating'
  | 'open_to_marriage'
  | 'casual_meeting'
  | 'friendship_first';
export type RelationshipPace = 'slow' | 'moderate' | 'fast';
export type ContactFreq = 'low' | 'medium' | 'high';
export type MarriageOpenness = 'open_to_marriage' | 'not_decided' | 'no_marriage';

export interface RelationshipPreferenceInput {
  intent: RelationshipIntent;
  pace: RelationshipPace;
  contactFrequency: ContactFreq;
  marriageOpenness?: MarriageOpenness;
  extra?: Record<string, unknown>;
}

// ============== 마이페이지 (FR-J) ==============

export interface MeSummary {
  user: {
    id: string;
    gender: string;
    birthYear: number;
    region1: string;
    region2: string | null;
    membershipType: string;
    status: string;
  };
  profile: {
    intro: string | null;
    jobCategory: string | null;
    lifestyleTags: string[];
    completionScore: number;
    mainPhotoUrl: string | null;
  } | null;
  verification: {
    identityVerified: boolean;
    faceMatchStatus: string;
    ageVerified: boolean;
    mannerPledgeAgreed: boolean;
    singlePledgeAgreed: boolean;
    employmentVerificationStatus: string;
  };
  onboardingCompleted: boolean;
}

export interface MyVerifications {
  identityVerified: boolean;
  identityVerifiedAt: string | null;
  faceMatchStatus: 'not_submitted' | 'pending' | 'verified' | 'rejected';
  faceVerifiedAt: string | null;
  ageVerified: boolean;
  mannerPledgeAgreed: boolean;
  mannerPledgeAgreedAt: string | null;
  singlePledgeAgreed: boolean;
  singlePledgeAgreedAt: string | null;
  employmentVerificationStatus: 'not_submitted' | 'pending' | 'verified' | 'rejected';
  employmentVerifiedAt: string | null;
}
