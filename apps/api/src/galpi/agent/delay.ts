import { POLICY } from '@prologue/shared';
import { kstHour } from '../time';

/** 바로 / 짧게 / 몇 초 / 몇 분 이상 (에이전트 설계 7.1) */
export type ReplyTier = 'now' | 'short' | 'normal' | 'long';

/**
 * 텀을 정하는 재료. 구독 여부·접속 빈도·지난 행동은 넣지 않는다 —
 * "돈 내면 빨리 답한다"는 바쁜 갈피 설정을 깨고, 자주 안 온 사람에게 느리게 답하면 벌이 된다 (7.1, 하드룰 6)
 */
export interface DelayInput {
  /** 선택지로 고른 답 */
  choiceAnswer: boolean;
  /** 사용자가 이야기를 들려주는 중 (직전 신호) */
  sharing: boolean;
  /** 오늘(한국 날짜) 주고받은 묶음 수 */
  dayBatches: number;
  now: Date;
}

/** 한국 시간 23시부터 다음 날 6시 전까지 */
export function isLateNight(now: Date): boolean {
  const { startHour, endHour } = POLICY.galpi.agent.lateNight;
  const hour = kstHour(now);
  return hour >= startHour || hour < endHour;
}

/** 이번 묶음의 답을 언제 만들지. 길면 몇 분 사이에서 고르고, 답이 오면 알림을 보낸다 */
export function replyDelay(input: DelayInput, random: () => number = Math.random): { tier: ReplyTier; ms: number } {
  const ms = POLICY.galpi.agent.delayMs;
  if (input.choiceAnswer) return { tier: 'now', ms: ms.now };
  if (input.dayBatches >= POLICY.galpi.agent.longDayBatches || isLateNight(input.now)) {
    return { tier: 'long', ms: Math.round(ms.longMin + random() * (ms.longMax - ms.longMin)) };
  }
  if (input.sharing) return { tier: 'short', ms: ms.short };
  return { tier: 'normal', ms: ms.normal };
}
