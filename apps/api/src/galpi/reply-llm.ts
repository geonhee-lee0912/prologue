import { Logger } from '@nestjs/common';
import type { GalpiMessage, GalpiState } from '@prisma/client';
import {
  CONDITION_FACTS,
  findForbidden,
  type LlmMessage,
  type LlmProvider,
  POLICY,
  PRACTICAL_FACTS,
  pseudonymize,
  WIKI_PAGES,
  type WikiPageKey,
} from '@prologue/shared';
import { describeError } from '../common/describe-error';
import type { PrismaService } from '../prisma/prisma.service';
import { pageGaps } from './known';
import { stripUnstorableChars } from './messages';
import { profileLines, type HistoryLine, type ReplyPromptInput } from './prompt/reply-prompt';
import { type ParsedReply, parseReply, readCrisisSignal } from './reply';
import type { CrisisKind } from './safety/crisis';
import { enforceVoice } from './voice';
import type { WikiService, WikiSnapshot } from './wiki/wiki.service';

const logger = new Logger('GalpiReply');

/**
 * 갈피 답의 출력 한도 — 모델의 보이지 않는 추론도 이 안에서 쓴다. 400 이면 추론이 다 써 답이 비는 일이 잦았다(실제 GPT-6 Luna 평가 12-13).
 * 한도는 상한일 뿐 쓴 만큼만 값을 낸다. 추론 세기는 낮추지 않는다(운영자 12-13)
 */
export const REPLY_MAX_OUTPUT_TOKENS = 2000;

/** pseudonymize() 가 이름 자리에 넣는 말 — 갈피가 그대로 따라 쓰면 호칭 자리표시자로 돌린다 */
const PSEUDONYM_NAME = '[이름]';

/** 갈피 답 프롬프트의 사용자별 재료 — 서고, 빈칸, 아직 모르는 칸, 가명처리한 최근 대화 (대화·먼저 말 걸기) */
export async function loadReplyInput(
  deps: { prisma: Pick<PrismaService, 'galpiMessage'>; wiki: Pick<WikiService, 'snapshot'> },
  userId: string,
  state: Pick<GalpiState, 'speechLevel' | 'knownAt'>,
  displayName: string | null,
  flags: ReplyPromptInput['flags'],
  batch?: { from: Date | null; until: Date },
): Promise<{ input: ReplyPromptInput; snapshot: WikiSnapshot; numbered: string[] }> {
  const snapshot = await deps.wiki.snapshot(userId);
  const { context, unanswered } = batch
    ? await batchHistory(deps.prisma, userId, batch)
    : { context: await lastLines(deps.prisma, userId, POLICY.galpi.historyWindow), unanswered: [] };
  // 답할 사용자 말이 여럿이면 번호를 붙인다 — 일정이 어느 말에서 나왔는지 받아, 그 말을 지우면 일정도 지워지게 한다
  const toNumber = unanswered.filter((m) => m.sender === 'user');
  const numbered = toNumber.length > 1 ? toNumber.map((m) => m.id) : [];
  const history: HistoryLine[] = [...context, ...unanswered].map((m) => ({
    sender: m.sender === 'galpi' ? 'galpi' : 'user',
    text: m.sender === 'user' ? pseudonymize(m.content, { name: displayName }) : m.content,
    ...(numbered.includes(m.id) ? { index: numbered.indexOf(m.id) + 1 } : {}),
  }));
  const claimCounts = Object.fromEntries(WIKI_PAGES.map((p) => [p, snapshot.pages[p].length])) as Record<WikiPageKey, number>;
  return {
    snapshot,
    numbered,
    input: {
      speechLevel: state.speechLevel,
      known: state.knownAt !== null,
      pages: Object.fromEntries(WIKI_PAGES.map((p) => [p, snapshot.pages[p].map((c) => c.text)])) as Record<WikiPageKey, string[]>,
      gaps: pageGaps(claimCounts),
      missingPractical: PRACTICAL_FACTS.filter((f) => !snapshot.facts[f]?.value),
      askableConditions: CONDITION_FACTS.filter((f) => !!snapshot.facts[f]?.value && snapshot.facts[f]?.letterAllowed === null),
      flags,
      history,
      turn: null,
      profile: profileLines(snapshot.facts).map((line) => pseudonymize(line, { name: displayName })),
    },
  };
}

/** 마지막 말 n개를 오래된 순으로 (before 가 있으면 그때까지) */
async function lastLines(prisma: Pick<PrismaService, 'galpiMessage'>, userId: string, n: number, before?: Date): Promise<GalpiMessage[]> {
  if (n <= 0) return [];
  const rows = await prisma.galpiMessage.findMany({
    where: { userId, kind: 'text', ...(before ? { createdAt: { lte: before } } : {}) },
    orderBy: { createdAt: 'desc' },
    take: n,
  });
  return rows.reverse();
}

/**
 * 답할 묶음의 대화 — 아직 답하지 않은 말(from 뒤 ~ until)은 모두 넣고, 남는 자리만큼 그 앞의 답한 대화를 붙인다.
 * 최근 대화 한도로 묶음 앞쪽을 자르면 그 말은 답한 것으로 처리돼 다음 답에도 오지 않는다. until 뒤에 온 말은 다음 묶음이 답한다
 */
async function batchHistory(
  prisma: Pick<PrismaService, 'galpiMessage'>,
  userId: string,
  batch: { from: Date | null; until: Date },
): Promise<{ context: GalpiMessage[]; unanswered: GalpiMessage[] }> {
  const unanswered = await prisma.galpiMessage.findMany({
    where: { userId, kind: 'text', createdAt: { ...(batch.from ? { gt: batch.from } : {}), lte: batch.until } },
    orderBy: { createdAt: 'asc' },
  });
  // 갈피가 아직 한 번도 답하지 않았으면 모든 말이 이번 묶음이다
  if (!batch.from) return { context: [], unanswered };
  const context = await lastLines(prisma, userId, POLICY.galpi.historyWindow - unanswered.length, batch.from);
  return { context, unanswered };
}

/** 위기 신호의 세기 — 큰 쪽이 더 센 신호다 */
const CRISIS_RANK: Record<CrisisKind, number> = { none: 0, danger: 1, self_harm: 2 };

function strongerCrisis(a: CrisisKind, b: CrisisKind): CrisisKind {
  return CRISIS_RANK[b] > CRISIS_RANK[a] ? b : a;
}

export interface ReplyOutcome {
  /** 쓸 수 있는 답. 없으면 null — 대화는 대체 문장으로 답하고, 먼저 말 걸기는 보내지 않는다 */
  reply: ParsedReply | null;
  /** JSON 으로 읽을 수 있었던 모든 시도가 알린 위기 신호 중 가장 센 것. 그 답을 버렸어도, 쓸 말풍선이 없었어도 남는다 */
  crisis: CrisisKind;
}

/**
 * 갈피 답을 받는다 — 금지 표현(과 extraBanned 가 찾은 말)이 나오거나 읽을 수 없으면 한 번 다시 묻는다.
 * 그래도 안 되거나 LLM 이 실패하면 reply 는 null (리뷰 1). 대화는 대체 문장으로 답하고, 먼저 말 걸기는 보내지 않는다.
 * crisis 는 JSON 으로 읽을 수 있었던 모든 시도(쓸 수 있는 말풍선이 없던 답 포함 — readCrisisSignal)가 알린 signals.crisis 중
 * 가장 센 것이다(self_harm > danger > none).
 * 금지 표현 등으로 그 답의 글을 버려도 갈피가 알린 위기 신호는 잃지 않는다 — 부르는 쪽이 안전 안내를 붙일 수 있게.
 * 받아들인 답이 있으면 그 답의 signals.crisis 도 같은 값으로 맞춰, 성공하면 crisis 와 reply.signals.crisis 가 늘 같다
 */
export async function completeReply(
  llm: LlmProvider,
  request: { userId: string; purpose: 'reply' | 'proactive'; messages: LlmMessage[] },
  extraBanned: (text: string) => string[] = () => [],
  /** 이번 수에 맞는 모양인지 — 어긋나면 고칠 말을 돌려준다(선택지 수인데 choice 없음, 반응 수인데 질문). 한 번만 다시 묻는다 */
  shape: (reply: ParsedReply) => string | null = () => null,
): Promise<ReplyOutcome> {
  let prompt = request.messages;
  let crisis: CrisisKind = 'none';
  /** 모양만 어긋났던 답 — 다시 물은 답을 못 쓰면 대체 문장 대신 이걸 쓴다 */
  let misshapen: ParsedReply | null = null;
  for (let attempt = 0; attempt < 2; attempt += 1) {
    let raw: string;
    try {
      const result = await llm.complete({
        purpose: request.purpose,
        userId: request.userId,
        messages: prompt,
        responseFormat: 'json',
        maxOutputTokens: REPLY_MAX_OUTPUT_TOKENS,
      });
      raw = result.content;
    } catch (error) {
      // 원인(상태·code·시간 초과)만 남긴다 — 오류 메시지는 쓰지 않는다 (CLAUDE.md 10.3)
      logger.warn(`${request.purpose} llm failed user=${request.userId} error=${describeError(error)}`);
      return { reply: null, crisis };
    }
    const parsed = parseReply(raw);
    // 글을 못 쓰게 되더라도 갈피가 알린 위기 신호는 남긴다 — 쓸 수 있는 말풍선이 없어 parseReply 가 null 인 답도
    crisis = strongerCrisis(crisis, parsed ? parsed.signals.crisis : readCrisisSignal(raw));
    // LLM 이 JSON 안에 \ud83d 처럼 짝 없는 서로게이트를 쓰면 저장이 거절될 수 있다 — 저장 전에 빼고, 비어 버린 말풍선은 버린다
    const bubbles = (parsed?.bubbles ?? [])
      .map((b) => ({ ...b, text: enforceVoice(stripUnstorableChars(b.text).split(PSEUDONYM_NAME).join('{name}')) }))
      .filter((b) => b.text);
    const banned = bubbles.flatMap((b) => [...findForbidden(b.text), ...extraBanned(b.text)]);
    if (parsed && bubbles.length > 0 && banned.length === 0) {
      // 버려진 앞 시도가 더 센 신호를 알렸다면 받아들인 답의 신호도 그 값으로 맞춘다 (crisis 와 reply.signals.crisis 는 늘 같다)
      const usable = { ...parsed, bubbles, signals: { ...parsed.signals, crisis } };
      const fix = attempt === 0 ? shape(usable) : null;
      if (!fix) return { reply: usable, crisis };
      misshapen = usable;
      prompt = [...request.messages, { role: 'system', content: `방금 답이 이번 수에 맞지 않았다. ${fix} JSON 으로 다시 답한다.` }];
      continue;
    }
    const note = banned.length
      ? `방금 답에 쓰지 않는 말(${banned.join(', ')})이 있었다. 그 말 없이 JSON 으로 다시 답한다.`
      : '방금 답이 형식에 맞지 않았다. 규칙대로 JSON 객체 하나로 다시 답한다.';
    prompt = [...request.messages, { role: 'system', content: note }];
  }
  if (misshapen) return { reply: { ...misshapen, signals: { ...misshapen.signals, crisis } }, crisis };
  // 로그에는 사용자 ID 만 — 답의 내용이나 걸린 말은 남기지 않는다 (CLAUDE.md 10.3)
  logger.warn(`${request.purpose} reply unusable user=${request.userId}`);
  return { reply: null, crisis };
}
