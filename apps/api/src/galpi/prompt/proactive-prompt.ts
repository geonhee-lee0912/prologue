import type { LlmMessage } from '@prologue/shared';
import type { ProactiveTopic } from '../agent/schedules';
import { buildReplyMessages, MISSING_PRACTICAL_LABEL, type ReplyPromptInput } from './reply-prompt';

/** 먼저 말 걸기 — 대화와 같은 앞부분(캐시)을 그대로 쓰고, 끝에 지시를 붙인다 (AI 엔진 문서 7장) */
export const PROACTIVE_INSTRUCTION = [
  '[먼저 말 걸기] 사용자가 한동안 말이 없다. 갈피가 먼저 짧게 말을 건다.',
  '- 소재는 아래 [이번 소재] 하나를 따른다.',
  '- 말풍선 하나, 질문 하나로 끝낸다. 버튼은 건네지 않는다(quickReply 는 null).',
  '- 답이 없었던 지난 말과 같은 것을 다시 묻지 않는다.',
  '- 기다렸다, 왜 안 오냐, 서운하다는 말을 하지 않는다. 답을 재촉하지 않는다.',
  '- 잠금화면에 보일 수 있다. 소개·다른 사람 이야기와 민감한 이야기는 꺼내지 않는다.',
  '- JSON 객체 하나로만 답한다.',
].join('\n');

/** 소재 하나에 대한 지시 — 서버가 순서대로 골랐다 (에이전트 설계 10.2). 일정의 할 일은 가명처리를 마친 것을 받는다 */
function topicInstruction(topic: ProactiveTopic): string {
  switch (topic.kind) {
    case 'practical':
      return `[이번 소재] [${MISSING_PRACTICAL_LABEL}] 중 하나를 대화하듯 가볍게 묻는다.`;
    case 'schedule':
      return `[이번 소재] 지난번에 말한 "${topic.what}", 어땠는지 한 번만 가볍게 묻는다. 결과를 짐작하지 않는다.`;
    case 'thin_page':
      return '[이번 소재] [서고]의 "다음에 꺼낼 것"이 있으면 그것부터, 없으면 [빈칸] 쪽의 가벼운 이야기로 건다.';
    case 'light':
      return '[이번 소재] [갈피의 취향] 하나를 꺼내거나 가벼운 이야기로 건다.';
  }
}

export function buildProactiveMessages(input: ReplyPromptInput, topic: ProactiveTopic): LlmMessage[] {
  return [...buildReplyMessages(input), { role: 'system', content: `${PROACTIVE_INSTRUCTION}\n${topicInstruction(topic)}` }];
}
