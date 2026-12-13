import { POLICY } from '@prologue/shared';
import { kstDateKey } from '../time';

export type ThreadOpener = 'galpi' | 'user';

export interface ThreadState {
  threadOpener: ThreadOpener | null;
  threadAt: Date | null;
}

/** 지금 열린 대화를 연 쪽. 맺었거나(연 쪽 없음) 긴 공백이 지났으면 닫힌 것이다 (에이전트 설계 9장) */
export function openThread(state: ThreadState, now: Date): ThreadOpener | null {
  if (!state.threadOpener || !state.threadAt) return null;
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
