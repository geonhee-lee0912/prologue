import { Logger } from '@nestjs/common';
import { findForbidden, LETTER_STORY_MAX, LlmError, type LlmMessage, type LlmProvider, scrubForStorage, type WikiPageKey } from '@prologue/shared';
import { truncateCodePoints } from '../galpi/text';
import { buildMatchMessages } from './match-prompt';

/** LLM 에 넘기는 한 사람 — 가명(별칭)·나이·생활권·서고 문장·실용 정보. 이름·연락처·사진은 없다 (CLAUDE.md 13장) */
export interface MatchPerson {
  /** '기준' · '후보1'… */
  alias: string;
  age: number;
  area: string;
  claims: { id: string; page: WikiPageKey; text: string }[];
  /** '흡연: 안 피워요' 같은 줄 — 조건 정보(학교·소득·주거·회사)는 넣지 않는다 (하드룰 8) */
  practical: string[];
  /** 민감정보 별도 동의가 있을 때만 (CLAUDE.md 10.2b) */
  religion: string | null;
}

export interface SideText {
  why: string;
  offPreference: string | null;
  groundClaimIds: string[];
  stories: string[];
}

export interface MatchPick {
  alias: string;
  /** 기준에게 보이는 글 */
  forSelf: SideText;
  /** 고른 후보에게 보이는 글 */
  forCandidate: SideText;
}

interface RawSide {
  why: string;
  offPreference: string | null;
  grounds: string[];
  stories: string[];
}

const log = new Logger('MatchLlm');

function readSide(value: unknown): RawSide | null {
  if (typeof value !== 'object' || value === null) return null;
  const v = value as Record<string, unknown>;
  if (typeof v.why !== 'string' || !v.why.trim()) return null;
  if (v.offPreference !== null && v.offPreference !== undefined && typeof v.offPreference !== 'string') return null;
  const grounds = Array.isArray(v.grounds) ? v.grounds.filter((g): g is string => typeof g === 'string') : [];
  const stories = Array.isArray(v.stories) ? v.stories.filter((s): s is string => typeof s === 'string' && s.trim() !== '') : [];
  const off = typeof v.offPreference === 'string' && v.offPreference.trim() ? v.offPreference.trim() : null;
  return { why: v.why.trim(), offPreference: off, grounds, stories: stories.map((s) => s.trim()) };
}

/** 'none' = 고르지 않음, null = 형식 오류(알 수 없는 별칭 포함) */
export function parseMatch(raw: string, aliases: string[]): { alias: string; forSelf: RawSide; forCandidate: RawSide } | 'none' | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return null;
  }
  if (typeof parsed !== 'object' || parsed === null) return null;
  const p = parsed as Record<string, unknown>;
  if (p.pick === null) return 'none';
  if (typeof p.pick !== 'string' || !aliases.includes(p.pick)) return null;
  const forSelf = readSide(p.forSelf);
  const forCandidate = readSide(p.forCandidate);
  if (!forSelf || !forCandidate) return null;
  return { alias: p.pick, forSelf, forCandidate };
}

const SCORE = /\d+\s*(점|%|퍼센트)/;
const ALIAS = /기준|후보\s*\d/;

/** 보여 줄 글이 지켜야 할 것 — 어긋나면 그 이유, 괜찮으면 null */
function problem(side: RawSide): string | null {
  const texts = [side.why, side.offPreference ?? '', ...side.stories];
  const forbidden = texts.flatMap((t) => findForbidden(t));
  if (forbidden.length) return `쓰지 않는 말(${[...new Set(forbidden)].join(', ')})`;
  if (texts.some((t) => SCORE.test(t))) return '점수·확률 숫자';
  if (texts.some((t) => ALIAS.test(t))) return '별칭(기준·후보)';
  if (texts.some((t) => scrubForStorage(t).categories.length > 0 || scrubForStorage(t).text !== t)) return '민감정보나 연락처';
  return null;
}

function toSide(raw: RawSide, groundIds: Map<string, string>): SideText {
  return {
    why: raw.why,
    offPreference: raw.offPreference,
    groundClaimIds: [...new Set(raw.grounds.flatMap((g) => groundIds.get(g.trim()) ?? []))],
    stories: raw.stories.slice(0, 2).map((s) => truncateCodePoints(s, LETTER_STORY_MAX)),
  };
}

/**
 * 갈피에게 묻는다. 형식이 어긋나거나 금지 표현·점수·별칭·민감정보가 글에 있으면 한 번 다시 쓰게 하고, 그래도 아니면 보내지 않는다.
 * 실패 로그에는 userId 와 원인 종류만 남긴다 (CLAUDE.md 10.3)
 */
export async function judgeMatch(llm: LlmProvider, userId: string, self: MatchPerson, candidates: MatchPerson[]): Promise<MatchPick | 'none'> {
  const aliases = candidates.map((c) => c.alias);
  const groundIds = new Map<string, string>();
  for (const person of [self, ...candidates]) person.claims.forEach((c, i) => groundIds.set(`${person.alias}-${i + 1}`, c.id));

  const messages: LlmMessage[] = buildMatchMessages(self, candidates);
  for (let attempt = 0; attempt < 2; attempt++) {
    let raw: string;
    try {
      raw = (await llm.complete({ purpose: 'match', userId, messages, responseFormat: 'json', maxOutputTokens: 1500 })).content;
    } catch (error) {
      log.warn(`match llm failed user=${userId} code=${error instanceof LlmError ? (error.code ?? error.status ?? 'unknown') : 'unknown'}`);
      return 'none';
    }
    const parsed = parseMatch(raw, aliases);
    if (parsed === 'none') return 'none';
    const why = parsed === null ? 'JSON 형식' : (problem(parsed.forSelf) ?? problem(parsed.forCandidate));
    if (parsed !== null && why === null) {
      return { alias: parsed.alias, forSelf: toSide(parsed.forSelf, groundIds), forCandidate: toSide(parsed.forCandidate, groundIds) };
    }
    log.warn(`match answer rejected user=${userId} attempt=${attempt + 1} reason=${parsed === null ? 'format' : 'content'}`);
    messages.push({ role: 'assistant', content: raw }, { role: 'system', content: `방금 답에 어긋난 것(${why})이 있었다. 지킬 것을 지켜 JSON 으로 다시 답한다.` });
  }
  return 'none';
}
