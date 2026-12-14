import { type GalpiInputState, POLICY } from '@prologue/shared';
import type { OutsideFacts } from './outside-facts';
import type { ThreadOpener } from './thread';

/** 무료 하루 횟수를 판정하는 재료 (에이전트 설계 9장) */
export interface GateInput {
  /** 출시 전 모이는 기간 */
  gathering: boolean;
  facts: OutsideFacts;
  /** 알게 됨(knownAt) 뒤 — 그 전의 알아가는 대화는 세지 않는다 */
  known: boolean;
  /** 무료 하루 횟수 N. null 이면 정해지지 않아 제한하지 않는다 */
  limit: number | null;
  /** 오늘 센 수 */
  used: number;
  /** 지금 열린 대화를 연 쪽 */
  thread: ThreadOpener | null;
  /** 사용자가 이야기를 들려주는 중 (직전 신호) */
  sharing: boolean;
}

export type GateDecision =
  | {
      accept: true;
      /** 오늘 횟수로 센다 */
      counts: boolean;
      /** 열린 대화가 없어 이 말이 사용자가 연 대화가 된다 */
      opensUserThread: boolean;
      /** 이번 답에서 맺는다 — 횟수가 다 찼다 */
      mustClose: boolean;
    }
  | { accept: false };

/** 테스트에서 모이는 기간·무료 하루 횟수를 바꿔 끼우는 자리. 운영에서는 넣지 않아 POLICY 를 쓴다 */
export interface GateOverrides {
  gathering?: boolean;
  limit?: number | null;
}

export const GALPI_GATE = Symbol('GALPI_GATE');

export function gateConfig(overrides: GateOverrides = {}): { gathering: boolean; limit: number | null } {
  return {
    gathering: overrides.gathering ?? POLICY.galpi.gatheringPeriod,
    limit: overrides.limit !== undefined ? overrides.limit : POLICY.galpi.freeDailyTurns,
  };
}

/** 오늘 횟수를 세지 않는다 — 모이는 기간·구독·체험·알아가는 중·N 미정 */
export function unlimited(input: Pick<GateInput, 'gathering' | 'facts' | 'known' | 'limit'>): boolean {
  return input.gathering || input.facts.member === true || input.facts.trialActive || !input.known || input.limit === null;
}

/**
 * 사용자가 보낸 말을 받을지, 셀지 — 누가 대화를 열었나로 센다.
 * 갈피가 연 대화는 맺힐 때까지 세지 않고, 사용자가 연 대화는 주고받을 때마다 센다. 이야기 도중에는 끊지 않는다
 */
export function decideTalk(input: GateInput): GateDecision {
  const opensUserThread = input.thread === null;
  if (unlimited(input)) return { accept: true, counts: false, opensUserThread, mustClose: false };
  if (input.thread === 'galpi') return { accept: true, counts: false, opensUserThread: false, mustClose: false };
  const limit = input.limit as number;
  if (input.used >= limit) {
    if (input.thread === null) return { accept: false };
    return { accept: true, counts: false, opensUserThread: false, mustClose: !input.sharing };
  }
  return { accept: true, counts: true, opensUserThread, mustClose: input.used + 1 >= limit && !input.sharing };
}

/** 앱이 보여 줄 입력 상태 — 막는 것은 편의이고 지키는 것은 decideTalk 다 */
export function inputState(input: GateInput): GalpiInputState {
  if (unlimited(input) || input.used < (input.limit as number)) return 'free';
  return input.thread ? 'reply_only' : 'closed';
}
