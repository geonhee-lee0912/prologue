import type { GalpiMessage, Prisma } from '@prisma/client';
import {
  GALPI_EXPRESSIONS,
  type GalpiExpression,
  type GalpiMessageDto,
  isConditionFact,
  isPracticalFact,
  MASKED_TEXT_DISPLAY,
  POLICY,
  type QuickReplyOption,
  type QuickReplySpec,
  quickReplyOptions,
  renderName,
} from '@prologue/shared';
import type { PrismaService } from '../prisma/prisma.service';

export interface MessageRenderContext {
  displayName: string | null;
  /** 말을 놓은 때. 이 뒤의 갈피 말만 반말 호칭이다 — 지난 대화의 호칭은 바뀌지 않는다 */
  casualSince: Date | null;
}

/** 짝 없는 서로게이트(u 플래그에서 \p{Surrogate} 는 짝이 맞지 않은 글자만 잡는다 — 이모지는 그대로)와 널 문자 */
const UNSTORABLE_CHARS = /\p{Surrogate}|\u0000/gu;

/**
 * 저장할 수 없는 글자를 뺀다. 짝 없는 서로게이트는 Prisma 엔진이, 널 문자는 PostgreSQL 이 저장을 거절해 500 으로 끝날 수 있다 (리뷰 1).
 * 사용자 말과 LLM 답 모두 저장하기 전에 거친다
 */
export function stripUnstorableChars(text: string): string {
  return text.replace(UNSTORABLE_CHARS, '');
}

const CHOICE_KEY = /^c[1-4]$/;

/** 저장된 선택지 — c1..c4 와 빈 글이 아닌 이름이 2~4개일 때만 */
function readChoiceOptions(value: unknown): QuickReplyOption[] | null {
  if (!Array.isArray(value)) return null;
  const { min, max } = POLICY.galpi.agent.choice;
  if (value.length < min || value.length > max) return null;
  const options = value.map((item) => {
    if (!item || typeof item !== 'object') return null;
    const { key, label } = item as Record<string, unknown>;
    return typeof key === 'string' && CHOICE_KEY.test(key) && typeof label === 'string' && label.length > 0 ? { key, label } : null;
  });
  return options.every((o) => o !== null) ? (options as QuickReplyOption[]) : null;
}

/** 저장된 버튼 { type, fact?, options? } 를 읽는다. 모양이 틀리면 null */
export function readQuickReply(value: unknown): QuickReplySpec | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const { type, fact, options, appointmentId, until } = value as Record<string, unknown>;
  if (type === 'meeting_attendance') {
    return typeof appointmentId === 'string' && typeof until === 'string' && !Number.isNaN(Date.parse(until)) ? { type, appointmentId, until } : null;
  }
  if (type === 'speech_level' || type === 'membership_pitch' || type === 'meeting_area' || type === 'intro_ready' || type === 'pass_help' || type === 'waiting_note') return { type };
  if (type === 'choice') {
    const read = readChoiceOptions(options);
    return read ? { type, options: read } : null;
  }
  if (typeof fact !== 'string') return null;
  if (type === 'condition_permission' && isConditionFact(fact)) return { type, fact };
  if (type === 'practical' && isPracticalFact(fact)) return { type, fact };
  return null;
}

function toExpression(value: string | null): GalpiExpression | null {
  return value && (GALPI_EXPRESSIONS as readonly string[]).includes(value) ? (value as GalpiExpression) : null;
}

/** 응답 DTO — 갈피 말의 {name} 은 여기서 바꾸고, 내 말의 가린 자리는 알아볼 수 있게 보인다 */
export function toMessageDto(m: GalpiMessage, ctx: MessageRenderContext): GalpiMessageDto {
  const base = { id: m.id, from: m.sender === 'galpi' ? ('galpi' as const) : ('me' as const), at: m.createdAt.toISOString() };
  if (m.kind === 'emoticon') return { ...base, kind: 'emoticon', expression: toExpression(m.expression) ?? 'welcome' };
  if (m.kind === 'letter') return { ...base, kind: 'letter', ...(m.introductionId ? { letterId: m.introductionId } : {}) };

  const style = ctx.casualSince && m.createdAt >= ctx.casualSince ? 'casual' : 'mixed';
  const text =
    m.sender === 'galpi'
      ? renderName(m.content, ctx.displayName, style)
      : m.content.replace(/\[민감정보:[^\]]+\]/g, MASKED_TEXT_DISPLAY);
  const expression = toExpression(m.expression);
  const spec = readQuickReply(m.quickReply);
  return {
    ...base,
    kind: 'text',
    text,
    ...(expression ? { expression } : {}),
    ...(spec
      ? {
          quickReply: {
            type: spec.type,
            ...(spec.fact ? { fact: spec.fact } : {}),
            options: quickReplyOptions(spec),
            answeredKey: m.answeredKey,
            ...(spec.until ? { until: spec.until } : {}),
            ...(spec.appointmentId ? { appointmentId: spec.appointmentId } : {}),
          },
        }
      : {}),
  };
}

/**
 * 이름과 말 놓은 때 — 갈피 말의 {name} 을 바꿀 때
 * 말 놓기는 꺼낸 뒤 버튼으로 받으므로 꺼낸 때(casualOfferedAt)를 경계로 쓴다. 꺼내고 답하기 전 몇 마디가 반말 호칭으로 보일 수 있지만
 * 그 사이에 {name} 이 나올 일은 드물다
 */
export async function loadRenderContext(prisma: Pick<PrismaService, 'user' | 'galpiState'>, userId: string): Promise<MessageRenderContext> {
  const [user, state] = await Promise.all([
    prisma.user.findUnique({ where: { id: userId }, select: { profile: { select: { displayName: true } } } }),
    prisma.galpiState.findUnique({ where: { userId } }),
  ]);
  const casualSince = state?.speechLevel === 'casual' ? (state.casualOfferedAt ?? state.firstMeetingAt) : null;
  return { displayName: user?.profile?.displayName ?? null, casualSince };
}

export interface GalpiLine {
  kind?: 'text' | 'emoticon';
  content: string;
  expression?: string | null;
  quickReply?: QuickReplySpec | null;
  safety?: boolean;
  proactive?: boolean;
}

function toJson(spec: QuickReplySpec): Prisma.InputJsonObject {
  if (spec.type === 'choice') return { type: spec.type, options: (spec.options ?? []).map((o) => ({ key: o.key, label: o.label })) };
  if (spec.type === 'meeting_attendance') return { type: spec.type, appointmentId: spec.appointmentId ?? '', until: spec.until ?? '' };
  return spec.fact ? { type: spec.type, fact: spec.fact } : { type: spec.type };
}

/** 갈피 말 하나를 저장한다 */
export function saveGalpiLine(prisma: Pick<PrismaService, 'galpiMessage'>, userId: string, line: GalpiLine, at: Date): Promise<GalpiMessage> {
  return prisma.galpiMessage.create({
    data: {
      userId,
      sender: 'galpi',
      kind: line.kind ?? 'text',
      content: line.content,
      expression: line.expression ?? null,
      quickReply: line.quickReply ? toJson(line.quickReply) : undefined,
      safety: line.safety ?? false,
      proactive: line.proactive ?? false,
      createdAt: at,
    },
  });
}

/**
 * 저장 순서에 맞는 시각 — 이미 저장된 어떤 말보다 뒤(want 와 마지막 말 +1ms 중 늦은 쪽).
 * 앱은 마지막으로 받은 말 뒤(after)를 조회하므로, LLM 을 기다리는 사이 다른 말이 먼저 저장됐으면 그 뒤에 놓아야 받는다 (PR 14 Codex 7차).
 * 겹친 저장과 섞이지 않게 상태 행을 잠근 뒤(같은 트랜잭션에서 galpiState 를 먼저 갱신한 뒤) 부른다
 */
export async function orderedAt(prisma: Pick<PrismaService, 'galpiMessage'>, userId: string, want: Date): Promise<Date> {
  const newest = await prisma.galpiMessage.findFirst({ where: { userId }, orderBy: { createdAt: 'desc' } });
  return new Date(Math.max(want.getTime(), (newest?.createdAt.getTime() ?? 0) + 1));
}

/**
 * 사용자가 마지막으로 말한 시각을 앞으로만 옮긴다 — 겹친 요청 중 먼저 시작한 쪽이 늦게 끝나도 되돌리지 않는다.
 * 답 묶음의 끝(batchUntil)과 해제 조건이 이 값이라, 뒤로 가면 더 나중 말이 답에서 빠진다
 */
export async function advanceLastUserMessageAt(prisma: Pick<PrismaService, 'galpiState'>, userId: string, at: Date): Promise<void> {
  const moved = await prisma.galpiState.updateMany({ where: { userId, lastUserMessageAt: { lt: at } }, data: { lastUserMessageAt: at } });
  if (moved.count === 0) await prisma.galpiState.updateMany({ where: { userId, lastUserMessageAt: null }, data: { lastUserMessageAt: at } });
}
