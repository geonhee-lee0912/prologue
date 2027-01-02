/**
 * 갈피가 건네는 버튼 답과 "다른 얘기 할래요" (에이전트 설계 8·12장, 화면 흐름 설계 — 건너뛰기 버튼)
 * 앱 안의 예시는 서버의 버튼 답(`quick-reply.service`)과 같은 모양으로 답한다. 서버에 이어져 있으면 서버가 정한다
 */
import { GALPI_COPY, type GalpiInputState, type GalpiQuickReplyDto } from '@prologue/shared';
import type { GalpiMessage } from './types';

type Ctx = { now: Date; newId: () => string };

/** 아직 답하지 않은 버튼 */
export function openQuickReply(message: GalpiMessage): GalpiQuickReplyDto | undefined {
  return message.kind === 'text' && message.quickReply && message.quickReply.answeredKey === null ? message.quickReply : undefined;
}

/**
 * 대화방에 보일 버튼 — 답하지 않았고, 그 뒤에 내가 한 마디도 하지 않았을 때만.
 * 버튼 대신 직접 말했으면 지난 카드는 닫는다. 갈피가 이어 말하는 것만으로는 닫지 않는다 (운영자 12-19)
 */
export function shownQuickReply(messages: GalpiMessage[], index: number, now = new Date()): GalpiQuickReplyDto | undefined {
  const reply = openQuickReply(messages[index]);
  // 지역 확인·같이 다듬기·기다림은 카드로 따로 그리고(GalpiMessageView), 준비 끝은 버튼이 없다
  if (!reply || ['meeting_area', 'pass_help', 'waiting_note', 'intro_ready'].includes(reply.type)) return undefined;
  // 만난 다음 날 참석 질문은 다른 말을 해도 답 기한(이틀째 끝)까지 남는다 (약속과 만남 설계 5장)
  if (reply.type === 'meeting_attendance') return reply.until && now.getTime() <= Date.parse(reply.until) ? reply : undefined;
  return !messages.slice(index + 1).some(m => m.from === 'me') ? reply : undefined;
}

/** 답하지 않은 서버의 지역 확인 카드 — 다른 말을 해도 닫지 않는다. 소개 준비가 이 카드에 걸려 있다 (소개 준비 연결 설계) */
export function openServerAreaCard(messages: readonly GalpiMessage[]): GalpiMessage | undefined {
  return messages.find(m => m.from === 'galpi' && openQuickReply(m)?.type === 'meeting_area');
}

/** 정해진 버튼의 갈피 답 — 서버와 같은 문구 */
function ack(reply: GalpiQuickReplyDto, key: string): string | null {
  if (reply.type === 'speech_level') return key === 'casual' ? GALPI_COPY.speechAck.casual : GALPI_COPY.speechAck.keep;
  if (reply.type === 'condition_permission') return key === 'allow' ? GALPI_COPY.conditionAck.allow : GALPI_COPY.conditionAck.deny;
  if (reply.type === 'practical') return GALPI_COPY.practicalAck;
  return null;
}

/**
 * 버튼 하나에 한 번만. 고른 말은 내 말로 남는다 — "직접 말할래요"와 구독 이야기는 말을 남기지 않는다.
 * 선택지에 대한 갈피의 반응은 서버가 텀 뒤에 만든다(앱 안의 예시는 반응을 지어내지 않는다)
 */
export function answerQuickReplyLocally(messages: GalpiMessage[], messageId: string, key: string, ctx: Ctx): GalpiMessage[] {
  const i = messages.findIndex(m => m.id === messageId);
  const question = messages[i];
  const reply = question && openQuickReply(question);
  const option = reply?.options.find(o => o.key === key);
  if (!reply || !option || question.kind !== 'text') return messages;
  const answered: GalpiMessage = { ...question, quickReply: { ...reply, answeredKey: key } };
  const next = messages.map((m, j) => j === i ? answered : m);
  if (reply.type === 'membership_pitch' || key === 'own') return next;
  const at = ctx.now.toISOString();
  const mine: GalpiMessage = { id: ctx.newId(), kind: 'text', from: 'me', text: option.label, at };
  const line = ack(reply, key);
  return line
    ? [...next, mine, { id: ctx.newId(), kind: 'text', from: 'galpi', text: line, at: new Date(ctx.now.getTime() + 1).toISOString() }]
    : [...next, mine];
}

/**
 * "다른 얘기 할래요"를 둘 때 — 갈피의 말이 마지막이고 그 말에 버튼이 없고, 갈피가 쓰는 중이 아니고 입력이 열려 있을 때.
 * 첫 인사의 첫 질문에는 두지 않는다 — 내가 한 번이라도 말한 뒤부터 (첫 만남 검토 12-12: 첫 질문은 그대로)
 */
export function skipOffered(messages: GalpiMessage[], opts: { writing: boolean; input: GalpiInputState }): boolean {
  const last = messages.at(-1);
  if (!last || opts.writing || opts.input === 'closed') return false;
  return last.kind === 'text' && last.from === 'galpi' && !last.quickReply && messages.some(m => m.from === 'me');
}

/**
 * 서버에 이어진 때 — 보내는 동안 버튼을 닫아 두 번 누르지 않게 하고(key), 실패하면 다시 연다(null).
 * 고른 말과 갈피의 받는 말은 서버가 돌려준다
 */
export function markQuickReply(messages: GalpiMessage[], messageId: string, key: string | null): GalpiMessage[] {
  const i = messages.findIndex(m => m.id === messageId);
  const question = messages[i];
  if (!question || question.kind !== 'text' || !question.quickReply) return messages;
  const next = [...messages];
  next[i] = { ...question, quickReply: { ...question.quickReply, answeredKey: key } };
  return next;
}
