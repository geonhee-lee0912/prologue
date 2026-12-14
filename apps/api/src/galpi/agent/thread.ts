import { POLICY } from '@prologue/shared';
import { kstDateKey } from '../time';

export type ThreadOpener = 'galpi' | 'user';

export interface ThreadState {
  threadOpener: ThreadOpener | null;
  threadAt: Date | null;
  /** 갈피가 먼저 건 뒤 답이 없는 수 */
  unansweredProactive?: number;
}

/**
 * 지금 열린 대화를 연 쪽. 맺었거나(연 쪽 없음) 긴 공백이 지났으면 닫힌 것이다 (에이전트 설계 9장).
 * 갈피가 먼저 건 말에 아직 답하지 않았으면 공백과 상관없이 열려 있다 — 먼저 건 이야기에는 언제든 답할 수 있다
 */
export function openThread(state: ThreadState, now: Date): ThreadOpener | null {
  if (!state.threadOpener || !state.threadAt) return null;
  if (state.threadOpener === 'galpi' && (state.unansweredProactive ?? 0) > 0) return 'galpi';
  const idleMs = POLICY.galpi.agent.threadIdleMinutes * 60_000;
  return now.getTime() - state.threadAt.getTime() < idleMs ? state.threadOpener : null;
}

export interface DayState {
  dayKey: string | null;
  dayBatches: number;
  dayFreeUsed: number;
}

/** 오늘(한국 날짜)의 하루 칸 — 날짜가 바뀌었으면 0 부터 */
export function today(state: DayState, now: Date): { dayKey: string; dayBatches: number; dayFreeUsed: number } {
  const dayKey = kstDateKey(now);
  return state.dayKey === dayKey ? { dayKey, dayBatches: state.dayBatches, dayFreeUsed: state.dayFreeUsed } : { dayKey, dayBatches: 0, dayFreeUsed: 0 };
}
