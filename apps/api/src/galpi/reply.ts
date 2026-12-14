import { GALPI_EXPRESSIONS, type GalpiExpression, isConditionFact, isPracticalFact, type QuickReplySpec } from '@prologue/shared';
import type { CrisisKind } from './safety/crisis';
import { truncateCodePoints } from './text';

export interface ReplyBubble {
  text: string;
  expression: GalpiExpression | null;
}

/** 대화에 나온 일정 — 날짜는 'YYYY-MM-DD'. 뜻(지난 날짜·범위·민감정보) 검사는 agent/schedules.ts 가 한다 */
export interface ReadSchedule {
  what: string;
  from: string;
  to: string;
  /** 일정이 나온 말의 번호 — 묶음의 말이 여럿일 때 프롬프트에 붙인 (1)(2)… */
  msg?: number;
}

/** 모델이 읽은 신호 — 다음 턴의 수에 쓴다 (에이전트 설계 5장) */
export interface ReplySignals {
  userUsedCasual: boolean;
  crisis: CrisisKind;
  /** 감정·사정을 털어놓음, 갈피에게 되물음 */
  opened: boolean;
  /** 새 사실이 나옴 */
  newFact: boolean;
  /** "ㅎㅎ", "그렇네요" 같은 맺는 말 */
  closingWords: boolean;
  /** 이야기를 이어 가고 싶어 함 */
  wantsMore: boolean;
  /** 한 화제가 마무리됨 */
  topicDone: boolean;
  schedules: ReadSchedule[];
}

export interface ParsedReply {
  bubbles: ReplyBubble[];
  quickReply: QuickReplySpec | null;
  /** 갈피가 낸 선택지 글. 개수·길이·금지 검사와 "이번 수가 선택지인가"는 부르는 쪽이 본다 */
  choice: string[] | null;
  signals: ReplySignals;
}

/** 모델이 알리지 않은 신호 */
export const QUIET_SIGNALS: Omit<ReplySignals, 'userUsedCasual' | 'crisis'> = {
  opened: false,
  newFact: false,
  closingWords: false,
  wantsMore: false,
  topicDone: false,
  schedules: [],
};

const MAX_BUBBLES = 2;
/** 말풍선 길이 상한 — 코드 포인트로 센다. UTF-16 칸으로 자르면 이모지(두 칸)를 반으로 갈라 깨진 문자열이 남는다 */
const MAX_BUBBLE_LENGTH = 300;
/** 한 답에서 받는 일정 수 */
const MAX_SCHEDULES = 3;
const DATE_KEY = /^\d{4}-\d{2}-\d{2}$/;

/** 갈피 답(JSON)을 읽는다. 읽을 수 없으면 null — 부르는 쪽이 대체 문장을 쓴다 (리뷰 1) */
export function parseReply(raw: string): ParsedReply | null {
  const json = extractJson(raw);
  if (!json || typeof json !== 'object' || Array.isArray(json)) return null;
  const obj = json as Record<string, unknown>;
  const bubbles = (Array.isArray(obj.messages) ? obj.messages : [])
    .map(toBubble)
    .filter((b): b is ReplyBubble => b !== null)
    .slice(0, MAX_BUBBLES);
  if (bubbles.length === 0) return null;
  return { bubbles, quickReply: toQuickReply(obj.quickReply), choice: toChoice(obj.choice), signals: toSignals(obj.signals) };
}

/**
 * 갈피 답(JSON)이 알린 위기 신호만 읽는다 — 쓸 수 있는 말풍선이 없어 parseReply 가 null 이어도 신호는 잃지 않게 (reply-llm.ts).
 * JSON 객체가 아니거나 신호가 없거나 틀리면 'none'. 말풍선이 있는 답에서는 parseReply 의 signals.crisis 와 같다
 */
export function readCrisisSignal(raw: string): CrisisKind {
  const json = extractJson(raw);
  if (!json || typeof json !== 'object' || Array.isArray(json)) return 'none';
  return toSignals((json as Record<string, unknown>).signals).crisis;
}

function extractJson(raw: string): unknown {
  const trimmed = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '');
  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
}

function toBubble(value: unknown): ReplyBubble | null {
  if (!value || typeof value !== 'object') return null;
  const { text, expression } = value as Record<string, unknown>;
  if (typeof text !== 'string' || !text.trim()) return null;
  const known = typeof expression === 'string' && (GALPI_EXPRESSIONS as readonly string[]).includes(expression);
  return { text: truncateCodePoints(text.trim(), MAX_BUBBLE_LENGTH), expression: known ? (expression as GalpiExpression) : null };
}

/** 말 놓기 버튼은 서버만 건넨다 — 갈피가 내면 버린다 */
function toQuickReply(value: unknown): QuickReplySpec | null {
  if (!value || typeof value !== 'object') return null;
  const { type, fact } = value as Record<string, unknown>;
  if (typeof fact !== 'string') return null;
  if (type === 'condition_permission' && isConditionFact(fact)) return { type, fact };
  if (type === 'practical' && isPracticalFact(fact)) return { type, fact };
  return null;
}

function toChoice(value: unknown): string[] | null {
  if (!Array.isArray(value)) return null;
  return value.filter((item): item is string => typeof item === 'string');
}

function toSchedules(value: unknown): ReadSchedule[] {
  if (!Array.isArray(value)) return [];
  return value
    .filter((item): item is ReadSchedule => {
      if (!item || typeof item !== 'object') return false;
      const { what, from, to } = item as Record<string, unknown>;
      return typeof what === 'string' && typeof from === 'string' && typeof to === 'string' && DATE_KEY.test(from) && DATE_KEY.test(to);
    })
    .slice(0, MAX_SCHEDULES)
    .map(({ what, from, to, msg }) => (Number.isInteger(msg) && (msg as number) >= 1 ? { what, from, to, msg } : { what, from, to }));
}

function toSignals(value: unknown): ReplySignals {
  const obj = value && typeof value === 'object' ? (value as Record<string, unknown>) : {};
  const crisis: CrisisKind = obj.crisis === 'danger' || obj.crisis === 'self_harm' ? obj.crisis : 'none';
  return {
    userUsedCasual: obj.userUsedCasual === true,
    crisis,
    opened: obj.opened === true,
    newFact: obj.newFact === true,
    closingWords: obj.closingWords === true,
    wantsMore: obj.wantsMore === true,
    topicDone: obj.topicDone === true,
    schedules: toSchedules(obj.schedules),
  };
}
