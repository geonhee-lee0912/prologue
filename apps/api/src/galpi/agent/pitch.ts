import { POLICY } from '@prologue/shared';
import type { OutsideFacts } from './outside-facts';

const DAY_MS = 86_400_000;

export interface PitchInput {
  gathering: boolean;
  facts: OutsideFacts;
  known: boolean;
  pitchLastAt: Date | null;
  /** 나중에(7일)·한동안 묻지 마(30일)로 쉬는 끝 */
  pitchRestUntil: Date | null;
  sensitiveJustNow: boolean;
  sharing: boolean;
  now: Date;
}

/**
 * 구독 이야기를 먼저 꺼내도 되는가 (에이전트 설계 12장 "가끔 먼저"의 울타리).
 * 무료 사용자에게만(모르면 꺼내지 않는다), 알게 된 뒤부터, 2주에 한 번까지.
 * 모이는 기간·힘든 순간 뒤 3일·민감한 이야기 직후·쉬는 기간·이야기 중에는 꺼내지 않는다
 */
export function pitchDue(input: PitchInput): boolean {
  if (input.gathering || input.facts.member !== false || input.facts.trialActive || !input.known) return false;
  if (input.sensitiveJustNow || input.sharing) return false;
  const now = input.now.getTime();
  if (input.pitchLastAt && now - input.pitchLastAt.getTime() < POLICY.galpi.agent.pitchIntervalDays * DAY_MS) return false;
  if (input.pitchRestUntil && now < input.pitchRestUntil.getTime()) return false;
  const hard = input.facts.lastHardMomentAt;
  if (hard && now - hard.getTime() < POLICY.membership.hardMomentRestDays * DAY_MS) return false;
  return true;
}
