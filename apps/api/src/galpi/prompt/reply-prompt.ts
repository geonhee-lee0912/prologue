import {
  type ConditionFact,
  type LlmMessage,
  type PracticalFact,
  WIKI_PAGE_TITLES,
  WIKI_PAGES,
  type WikiPageKey,
} from '@prologue/shared';
import type { Move } from '../agent/move';
import { busyInstruction, firstDayCloseInstruction, LIMIT_CLOSE_INSTRUCTION, MOVE_INSTRUCTIONS } from './move-instruction';
import { GALPI_SYSTEM_PROMPT } from './system-prompt';

export const MISSING_PRACTICAL_LABEL = '아직 모르는 실용 정보';
export const ASKABLE_CONDITION_LABEL = '편지 허락을 물을 수 있는 조건 정보';

export interface HistoryLine {
  sender: 'galpi' | 'user';
  text: string;
  /** 답할 묶음의 말이 여럿일 때 붙이는 번호 — 일정이 어느 말에서 나왔는지 받는다 */
  index?: number;
}

/** 서버가 정한 이번 턴 (에이전트 설계 4·7장) */
export interface TurnDirection {
  move: Move;
  /** 첫날 맛보기 한 줄로 맺는다 */
  firstDayClose: boolean;
  /** 답이 늦어 갈피가 둘러댈 서고 일. 늦지 않으면 null */
  busyReason: string | null;
  /** 무료 하루 횟수가 다 차 맺는다 — 안내는 서버가 붙인다 */
  limitClose: boolean;
  /** 한국 날짜 'YYYY-MM-DD' — 모델이 "다음 주" 같은 일정을 날짜로 옮길 때 쓴다 (10.3) */
  today: string;
}

export interface ReplyPromptInput {
  speechLevel: 'mixed' | 'casual';
  /** "소개할 만큼 알게 됨" — 아니면 알아가는 중 */
  known: boolean;
  /** 장별 문장. AI 만 보는 장도 갈피에게는 보인다 */
  pages: Record<WikiPageKey, string[]>;
  /** 빈칸인 보이는 장 */
  gaps: WikiPageKey[];
  missingPractical: PracticalFact[];
  /** 값은 아는데 편지 허락을 아직 묻지 않은 조건 정보 */
  askableConditions: ConditionFact[];
  flags: { sensitiveJustNow: boolean; skipped: boolean };
  /** 가명처리를 마친 최근 대화 (오래된 것부터) */
  history: HistoryLine[];
  /** 이번 턴의 수. 먼저 말 걸기는 null */
  turn: TurnDirection | null;
}

/** [고정 system — 캐시] + [사용자별 system] + [대화 기록] */
export function buildReplyMessages(input: ReplyPromptInput): LlmMessage[] {
  return [
    { role: 'system', content: GALPI_SYSTEM_PROMPT },
    { role: 'system', content: buildContext(input) },
    ...input.history.map((line): LlmMessage => ({
      role: line.sender === 'galpi' ? 'assistant' : 'user',
      content: line.index ? `(${line.index}) ${line.text}` : line.text,
    })),
  ];
}

export function buildContext(input: ReplyPromptInput): string {
  const lines: string[] = [];
  lines.push(
    input.speechLevel === 'casual'
      ? '[말투] 말을 놓았다. 질문까지 전부 반말로 한다("요즘도 걸어?").'
      : '[말투] 반존대. 맞장구는 반말, 질문과 부탁은 존댓말.',
  );
  lines.push(
    input.known
      ? '[지금] 이 사람을 소개할 만큼 알게 됐다. 매일 대화 — 기억 하나를 꺼내고 질문 하나로 끝낸다.'
      : '[지금] 아직 알아가는 중이다. 빈칸인 장 쪽으로 자연스럽게 화제를 돌린다.',
  );
  lines.push('[서고]');
  for (const page of WIKI_PAGES) {
    const claims = input.pages[page];
    lines.push(`- ${WIKI_PAGE_TITLES[page]}: ${claims.length ? claims.join(' / ') : '(비어 있음)'}`);
  }
  if (input.gaps.length) lines.push(`[빈칸] ${input.gaps.map((p) => WIKI_PAGE_TITLES[p]).join(', ')}`);
  if (input.missingPractical.length) lines.push(`[${MISSING_PRACTICAL_LABEL}] ${input.missingPractical.join(', ')}`);
  if (input.askableConditions.length) lines.push(`[${ASKABLE_CONDITION_LABEL}] ${input.askableConditions.join(', ')}`);
  if (input.flags.sensitiveJustNow) {
    lines.push('[주의] 방금 민감한 이야기가 나왔다. 들어 주고, 편지에 담지 않는다고 알리고, 이번에는 질문하지 않는다. 이모지를 쓰지 않는다.');
  }
  if (input.flags.skipped) lines.push('[주의] 사용자가 "다른 얘기 할래요"를 눌렀다. 이유를 묻지 말고 다른 화제로 간다.');
  if (input.turn) {
    lines.push(`[오늘] ${input.turn.today}`);
    lines.push(`[이번 수] ${MOVE_INSTRUCTIONS[input.turn.move]}`);
    if (input.turn.firstDayClose) lines.push(firstDayCloseInstruction());
    if (input.turn.limitClose) lines.push(LIMIT_CLOSE_INSTRUCTION);
    if (input.turn.busyReason) lines.push(busyInstruction(input.turn.busyReason));
  }
  lines.push('[형식] JSON 객체 하나로만 답한다.');
  return lines.join('\n');
}
