/**
 * 갈피 API 계약 — 서버(apps/api)와 앱(apps/mobile)이 같이 쓴다.
 * 출처: docs/superpowers/specs/2026-10-11-갈피-AI-엔진-design.md
 * 서버 계약: AI 만 보는 장(attraction, next_topics)은 어떤 응답에도 담지 않는다 (스펙 3.3)
 */

import { GALPI_COPY } from './copy';
import { ATTENDANCE_KEYS, MEETING_COPY } from '../introduction/appointments';

/** 갈피 표정 9종 — 표정 시트(r3) 순서 (갈피 문서 3.6 ③) */
export const GALPI_EXPRESSIONS = [
  'welcome',
  'wave',
  'curious',
  'thinking',
  'worried',
  'comfort',
  'shy',
  'proud',
  'sleepy',
] as const;
export type GalpiExpression = (typeof GALPI_EXPRESSIONS)[number];

/** 서고의 장 (스펙 3.3) */
export const VISIBLE_WIKI_PAGES = ['now', 'people', 'relationship', 'met'] as const;
export const AI_ONLY_WIKI_PAGES = ['attraction', 'next_topics'] as const;
export type VisibleWikiPage = (typeof VISIBLE_WIKI_PAGES)[number];
export type AiOnlyWikiPage = (typeof AI_ONLY_WIKI_PAGES)[number];
export type WikiPageKey = VisibleWikiPage | AiOnlyWikiPage;
export const WIKI_PAGES: readonly WikiPageKey[] = [...VISIBLE_WIKI_PAGES, ...AI_ONLY_WIKI_PAGES];

export const WIKI_PAGE_TITLES: Record<WikiPageKey, string> = {
  now: '요즘의 나',
  people: '사람들',
  relationship: '바라는 관계',
  met: '만난 뒤 이야기',
  attraction: '끌리는 것과 아닌 것',
  next_topics: '다음에 꺼낼 것',
};

export function isVisibleWikiPage(page: string): page is VisibleWikiPage {
  return (VISIBLE_WIKI_PAGES as readonly string[]).includes(page);
}

/** 구조화 칸 (스펙 3.4). 조건 정보는 본인이 허락한 항목만 편지에 담는다 (하드룰 8) */
export const CONDITION_FACTS = ['school', 'income_band', 'housing', 'company'] as const;
export const PRACTICAL_FACTS = ['smoking', 'marriage_intent', 'children_intent'] as const;
export type ConditionFact = (typeof CONDITION_FACTS)[number];
export type PracticalFact = (typeof PRACTICAL_FACTS)[number];
export type ProfileFactKey = ConditionFact | PracticalFact;

export function isConditionFact(key: string): key is ConditionFact {
  return (CONDITION_FACTS as readonly string[]).includes(key);
}

export function isPracticalFact(key: string): key is PracticalFact {
  return (PRACTICAL_FACTS as readonly string[]).includes(key);
}

/**
 * 갈피가 건네는 버튼 (스펙 5.2·5.3)
 * choice — 갈피가 만든 선택지 질문 (에이전트 설계 8장). membership_pitch — 구독 이야기 뒤 앱의 권유 카드 (에이전트 설계 12장)
 */
/** meeting_area·intro_ready·meeting_attendance 는 서버 코드만 만든다 — LLM 답의 버튼으로는 받지 않는다 (소개 준비 연결 설계, 약속과 만남 설계 5장) */
export type QuickReplyType = 'condition_permission' | 'practical' | 'speech_level' | 'choice' | 'membership_pitch' | 'meeting_area' | 'intro_ready' | 'meeting_attendance' | 'pass_help' | 'waiting_note';

export interface QuickReplyOption {
  key: string;
  label: string;
}

export interface QuickReplySpec {
  type: QuickReplyType;
  fact?: ProfileFactKey;
  /** choice 의 고를 것 (key c1~c4). "직접 말할래요"는 quickReplyOptions 가 붙인다 */
  options?: QuickReplyOption[];
  /** meeting_attendance 의 약속 번호와 답 받는 마지막 시각(ISO) */
  appointmentId?: string;
  until?: string;
}

const PRACTICAL_OPTIONS: Record<PracticalFact, QuickReplyOption[]> = {
  smoking: [
    { key: 'no', label: '안 피워요' },
    { key: 'sometimes', label: '가끔 피워요' },
    { key: 'yes', label: '피워요' },
  ],
  marriage_intent: [
    { key: 'yes', label: '생각 있어요' },
    { key: 'unsure', label: '아직 모르겠어요' },
    { key: 'no', label: '생각 없어요' },
  ],
  children_intent: [
    { key: 'yes', label: '원해요' },
    { key: 'unsure', label: '아직 모르겠어요' },
    { key: 'no', label: '원하지 않아요' },
  ],
};

export function quickReplyOptions(spec: QuickReplySpec): QuickReplyOption[] {
  switch (spec.type) {
    case 'condition_permission':
      return [
        { key: 'allow', label: '적어도 돼요' },
        { key: 'deny', label: '서고에만 둘게요' },
      ];
    case 'speech_level':
      return [
        { key: 'casual', label: '좋아, 편하게 하자' },
        { key: 'keep', label: '지금이 좋아요' },
      ];
    case 'practical':
      // 표를 그대로 내주면 받은 쪽이 고칠 때 다음 호출에도 번진다 — 다른 갈래처럼 매번 새로 만든다
      return spec.fact && isPracticalFact(spec.fact)
        ? PRACTICAL_OPTIONS[spec.fact].map((option) => ({ ...option }))
        : [];
    case 'choice':
      // "직접 말할래요"는 항상 둔다 (에이전트 설계 8장)
      return [...(spec.options ?? []).map((option) => ({ ...option })), { key: 'own', label: GALPI_COPY.choiceOwn }];
    case 'membership_pitch':
      return [
        { key: 'later', label: '나중에' },
        { key: 'mute', label: '한동안 묻지 마' },
      ];
    case 'meeting_area':
      // 지역은 앱이 소개 기준으로 먼저 저장한다 — 버튼은 "확인했다"만 알린다
      return [{ key: 'confirm', label: '이 지역이 좋아요' }];
    case 'pass_help':
      return [
        { key: 'no', label: '괜찮아요' },
        { key: 'yes', label: '같이 볼래요' },
      ];
    case 'waiting_note':
    case 'intro_ready':
      // 기다림 카드·준비 끝 표시 — 답하는 버튼이 아니다
      return [];
    case 'meeting_attendance':
      return ATTENDANCE_KEYS.map((key) => ({ key, label: MEETING_COPY.attendanceLabels[key] }));
  }
}

/** 응답 DTO */
export interface GalpiQuickReplyDto {
  type: QuickReplyType;
  fact?: ProfileFactKey;
  options: QuickReplyOption[];
  /** 이미 답했으면 고른 key */
  answeredKey: string | null;
  /** meeting_attendance — 이 시각까지 답할 수 있다 */
  until?: string;
  /** meeting_attendance — 내 약속 번호. "만났어요" 뒤 장소 후기 줄을 찾는다 */
  appointmentId?: string;
}

export interface GalpiMessageDto {
  id: string;
  from: 'galpi' | 'me';
  /** letter: 편지 카드 — letterId 로 GET v1/letters 의 편지를 가리킨다 */
  kind: 'text' | 'emoticon' | 'letter';
  text?: string;
  expression?: GalpiExpression;
  quickReply?: GalpiQuickReplyDto;
  letterId?: string;
  /** ISO 시각 */
  at: string;
}

/**
 * 지금 갈피에게 말할 수 있는가 (에이전트 설계 9장) — free: 자유롭게 · reply_only: 열린 대화에만 답할 수 있음 · closed: 오늘은 닫힘.
 * 앱이 막는 것은 편의이고, 지키는 것은 서버다
 */
export type GalpiInputState = 'free' | 'reply_only' | 'closed';

export interface GalpiStatusDto {
  input: GalpiInputState;
  /** 갈피가 답을 적고 있다 — 기다리는 답이 있다 (에이전트 설계 7.3·7.4) */
  writing: boolean;
  /** 만날 지역을 확인해 첫 소개 준비를 마쳤다 — 준비 끝 말(intro_ready)이 기록 창 밖이어도 앱이 안다 (소개 준비 연결 설계) */
  introReady: boolean;
}

export interface GalpiTurnResultDto {
  messages: GalpiMessageDto[];
  status?: GalpiStatusDto;
}

/** 갈피가 기억하는 것 — 보이는 장의 문장만 (스펙 3.3·3.6) */
export interface GalpiMemoryDto {
  id: string;
  page: VisibleWikiPage;
  pageTitle: string;
  text: string;
}

export interface GalpiReportDto {
  id: string;
  body: string;
  aiNotice: string;
  createdAt: string;
}

/** 편지·리포트에 붙는 AI 고지 (CLAUDE.md 13장, 화면과 같은 문구) */
export const AI_LETTER_NOTICE = '이 편지는 AI가 썼어요';

/** "다른 얘기 할래요" 를 누르면 저장되는 말 — 알아가기는 인터뷰가 아니다 (스펙 5.1) */
export const GALPI_SKIP_TEXT = '다른 얘기 할래요';

/** 저장할 때 가린 민감정보 자리를 사용자에게 보여줄 때 (CLAUDE.md 10.2b) */
export const MASKED_TEXT_DISPLAY = '(가린 이야기)';
