/**
 * 편지 계약 — 소개 엔진과 편지 (docs/superpowers/specs/2026-12-21-소개-엔진과-편지-design.md 6장)
 * 응답 어디에도 점수·근거 서고 문장·넘긴 이유·상대 내부 ID 가 없다 (하드룰 2, AGENTS.md 10.2)
 */

/** 내 이야기 한 문단의 최대 글자 수 — 앱 MAX_LETTER_STORY 와 같다 */
export const LETTER_STORY_MAX = 300;

/** open: 열림 · connected: 둘 다 수락 · passed: 내가 넘김 · partnerPassed: 상대가 넘김 · expired: 기한이 지남(또는 끊김) · ended: 연결한 대화가 끝남 */
export type LetterStatusDto = 'open' | 'connected' | 'passed' | 'partnerPassed' | 'expired' | 'ended';

export interface LetterStoryDto {
  id: string;
  text: string;
  /** suggested: 갈피의 제안 · approved: 본인이 담음(상대에게 간다) · omitted: 뺌 */
  state: 'suggested' | 'approved' | 'omitted';
  /** 되돌리기 할 바로 앞 모습 */
  previous?: { text: string; state: 'suggested' | 'approved' | 'omitted' };
}

/** 양쪽이 공개를 허락한 뒤에만 오는 상대의 편지 본문 */
export interface LetterPartnerDto {
  name: string;
  age: number;
  area: string;
  photoUrls: string[];
  practical: string[];
  badges: string[];
  /** 상대가 편지에 허락한 조건만 (하드룰 8) */
  allowedConditions: string[];
  /** 상대가 담은 이야기만 */
  stories: string[];
  /** 상대가 이야기를 사진보다 먼저 보여 주기로 했다 (무시·노쇼·기다림 설계 6.4) */
  leadWithStory?: boolean;
}

export interface LetterDto {
  id: string;
  status: LetterStatusDto;
  sentAt: string;
  expiresAt: string;
  /** "왜 이 분인가" — 닫힌 편지는 null */
  why: string | null;
  /** 선호에서 벗어난 점을 솔직하게 — 받는 나에게만 (컨셉 v2 6장) */
  offPreference: string | null;
  mySharing: boolean;
  partnerSharing: boolean;
  myAnswer: 'accept' | 'pass' | null;
  myStories: LetterStoryDto[];
  partner: LetterPartnerDto | null;
}

/** 만남에 관한 안내 — 누가·언제·몇 번 알렸는지는 없다 (AGENTS.md 10.2 예외) */
export interface NoShowNoticeDto {
  /** notice: 멈춤 예정 · reviewing: 사정을 읽는 중 · paused: 멈춤 · accepted: 사정을 받아들임 */
  stage: 'notice' | 'reviewing' | 'paused' | 'accepted';
  /** notice — 멈추기 시작하는 시각 */
  pauseFrom?: string;
  /** paused — 끝나는 시각 */
  until?: string;
  /** 사정을 읽었지만 예정대로 멈춘다 */
  appealRejected?: true;
}

/** 내 소개 상태 — 이유와 횟수는 없다 (무시·노쇼·기다림 설계 9.3) */
export interface IntroductionStandingDto {
  /** 편지가 줄어 있으면 끝나는 시각 */
  slowedUntil: string | null;
  noShow: NoShowNoticeDto | null;
  leadWithStory: boolean;
}

export interface LettersDto {
  letters: LetterDto[];
  /** 소개 쉬기 */
  paused: boolean;
  /** 옛 서버와 만난 앱에는 없을 수 있다 */
  standing?: IntroductionStandingDto;
}

export type LetterAnswerInput = { answer: 'accept' } | { answer: 'pass'; reason?: string };

export type LetterStoryChangeInput = { kind: 'approve'; text: string } | { kind: 'omit' } | { kind: 'undo' };
