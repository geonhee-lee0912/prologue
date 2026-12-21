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

export interface LettersDto {
  letters: LetterDto[];
  /** 소개 쉬기 */
  paused: boolean;
}

export type LetterAnswerInput = { answer: 'accept' } | { answer: 'pass'; reason?: string };

export type LetterStoryChangeInput = { kind: 'approve'; text: string } | { kind: 'omit' } | { kind: 'undo' };
