import { Logger } from '@nestjs/common';
import { findForbidden, isVisibleWikiPage, LETTER_STORY_MAX, LlmError, type LlmMessage, type LlmProvider, scrubForStorage, type WikiPageKey } from '@prologue/shared';
import { truncateCodePoints } from '../galpi/text';
import { buildMatchMessages } from './match-prompt';

/** LLM 에 넘기는 한 사람 — 가명(별칭)·나이·생활권·서고 문장·실용 정보. 이름·연락처·사진은 없다 (CLAUDE.md 13장) */
export interface MatchPerson {
  /** '기준' · '후보1'… */
  alias: string;
  age: number;
  area: string;
  /** text 는 갈피에게 보내는 가명 문장, story 는 본인에게 이야기로 제안할 원문(연락처 지움) — 갈피에게 보내지 않는다 */
  claims: { id: string; page: WikiPageKey; text: string; story?: string }[];
  /** '흡연: 안 피워요' 같은 줄 — 조건 정보(학교·소득·주거·회사)는 넣지 않는다 (하드룰 8) */
  practical: string[];
  /** 민감정보 별도 동의가 있을 때만 (CLAUDE.md 10.2b) */
  religion: string | null;
  /** 오래 기다린 사람 — 그 사람 쪽 기준만 조금 넓힌다 (무시·노쇼·기다림 설계 6.3) */
  longWait?: boolean;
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
/** 별칭이 새는 꼴 — 기록 번호(기준-1·후보2-3)나 후보N. 보통 말 "기준"은 아니다 */
const ALIAS = /(기준|후보\s*\d+)\s*-\s*\d|후보\s*\d/;

/** 보여 줄 글이 지켜야 할 것 — 어긋나면 그 이유, 괜찮으면 null */
function problem(side: RawSide, longWait: boolean): string | null {
  // 이야기는 기록 번호라 여기서 보지 않는다 — 서버가 그 사람의 문장으로 채운다
  const texts = [side.why, side.offPreference ?? ''];
  const forbidden = texts.flatMap((t) => findForbidden(t));
  if (forbidden.length) return `쓰지 않는 말(${[...new Set(forbidden)].join(', ')})`;
  if (texts.some((t) => SCORE.test(t))) return '점수·확률 숫자';
  if (texts.some((t) => ALIAS.test(t))) return '별칭(기준·후보)';
  if (longWait && texts.some((t) => /오래 기다/.test(t))) return '기다림이 길었다는 말';
  if (texts.some((t) => scrubForStorage(t).categories.length > 0 || scrubForStorage(t).text !== t)) return '민감정보나 연락처';
  return null;
}

/**
 * 이야기 제안 — 받는 사람 "자신"의 보이는 장 기록 번호만 받아 그 원문으로 채운다. 남의 기록·AI 만 보는 장·지어낸 글·민감정보가 든 문장은 버린다
 * (소개 엔진과 편지 설계 8.5 — 지시문이 아니라 서버가 지킨다)
 */
function storiesOf(refs: string[], owner: MatchPerson): string[] {
  const texts = refs.flatMap((ref) => {
    const match = /^(.+)-(\d+)$/.exec(ref.trim());
    if (!match || match[1] !== owner.alias) return [];
    const claim = owner.claims[Number(match[2]) - 1];
    if (!claim || !isVisibleWikiPage(claim.page)) return [];
    const text = (claim.story ?? claim.text).trim();
    const scrubbed = scrubForStorage(text);
    return text && scrubbed.text === text && scrubbed.categories.length === 0 ? [text] : [];
  });
  return [...new Set(texts)].slice(0, 2).map((t) => truncateCodePoints(t, LETTER_STORY_MAX));
}

function toSide(raw: RawSide, groundIds: Map<string, string>, owner: MatchPerson): SideText {
  return {
    why: raw.why,
    offPreference: raw.offPreference,
    groundClaimIds: [...new Set(raw.grounds.flatMap((g) => groundIds.get(g.trim()) ?? []))],
    stories: storiesOf(raw.stories, owner),
  };
}

/**
 * 갈피에게 묻는다. 형식이 어긋나거나 금지 표현·점수·별칭·민감정보가 글에 있으면 한 번 다시 쓰게 하고, 그래도 아니면 보내지 않는다.
 * 'none' = 갈피가 고르지 않음(오늘 다시 묻지 않는다), 'failed' = 부르기·답이 끝내 실패(다음 회차에 다시 묻는다).
 * 실패 로그에는 userId 와 원인 종류만 남긴다 (CLAUDE.md 10.3)
 */
export async function judgeMatch(llm: LlmProvider, userId: string, self: MatchPerson, candidates: MatchPerson[]): Promise<MatchPick | 'none' | 'failed'> {
  const aliases = candidates.map((c) => c.alias);
  const groundIds = new Map<string, string>();
  for (const person of [self, ...candidates]) person.claims.forEach((c, i) => groundIds.set(`${person.alias}-${i + 1}`, c.id));

  // 표시한 사람이 없으면 '오래 기다'는 새는 말이 아니라 보통 문장이다
  const longWait = [self, ...candidates].some((p) => p.longWait);
  const messages: LlmMessage[] = buildMatchMessages(self, candidates);
  for (let attempt = 0; attempt < 2; attempt++) {
    let raw: string;
    try {
      raw = (await llm.complete({ purpose: 'match', userId, messages, responseFormat: 'json', maxOutputTokens: 1500 })).content;
    } catch (error) {
      log.warn(`match llm failed user=${userId} code=${error instanceof LlmError ? (error.code ?? error.status ?? 'unknown') : 'unknown'}`);
      return 'failed';
    }
    const parsed = parseMatch(raw, aliases);
    if (parsed === 'none') return 'none';
    const why = parsed === null ? 'JSON 형식' : (problem(parsed.forSelf, longWait) ?? problem(parsed.forCandidate, longWait));
    if (parsed !== null && why === null) {
      const picked = candidates.find((c) => c.alias === parsed.alias)!;
      return { alias: parsed.alias, forSelf: toSide(parsed.forSelf, groundIds, self), forCandidate: toSide(parsed.forCandidate, groundIds, picked) };
    }
    log.warn(`match answer rejected user=${userId} attempt=${attempt + 1} reason=${parsed === null ? 'format' : 'content'}`);
    messages.push({ role: 'assistant', content: raw }, { role: 'system', content: `방금 답에 어긋난 것(${why})이 있었다. 지킬 것을 지켜 JSON 으로 다시 답한다.` });
  }
  return 'failed';
}
