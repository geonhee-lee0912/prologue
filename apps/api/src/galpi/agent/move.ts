import { POLICY } from '@prologue/shared';
import type { ReplySignals } from '../reply';

/**
 * 갈피가 이번 턴에 할 일 하나 (에이전트 설계 4.1)
 * follow 따라 묻기 · shift 옮기기 · choice 선택지 · react 반응만 · close 맺기 · pitch 구독 이야기
 */
export type Move = 'follow' | 'shift' | 'choice' | 'react' | 'close' | 'pitch';

/** 첫 대화(첫 만남부터 첫날 맺기까지) / 알아가는 중 / 알게 된 뒤 */
export type Phase = 'first_day' | 'knowing' | 'known';

export type MoveSignals = Pick<ReplySignals, 'opened' | 'newFact' | 'closingWords' | 'wantsMore' | 'topicDone'>;

export interface MoveInput {
  phase: Phase;
  /** 이번 묶음의 사용자 말 글자 수(코드 포인트) 합 */
  batchChars: number;
  /** 선택지로 고른 답 — 짧은 답으로 세지 않는다 */
  choiceAnswer: boolean;
  skipped: boolean;
  /** 이번 묶음에 민감한 이야기가 나왔다 — 받되 파고들지 않는다 (엔진 5장 "묻지 않는 순간") */
  sensitiveJustNow: boolean;
  /** 직전 턴에 모델이 읽은 신호. 처음에는 null */
  signals: MoveSignals | null;
  /** 이번 묶음까지 반영한 짧은 답 연속 수 */
  shortAnswerStreak: number;
  followUpCount: number;
  galpiQuestionStreak: number;
  turnsSinceChoice: number;
  lateNight: boolean;
  firstDayCloseDue: boolean;
  /** 무료 하루 횟수가 다 차 이번에 맺어야 한다 */
  limitClose: boolean;
  /** 구독 이야기를 꺼내도 된다 (pitch.ts) */
  pitchDue: boolean;
}

const SIGNAL_KEYS = ['opened', 'newFact', 'closingWords', 'wantsMore', 'topicDone'] as const;

/** 저장해 둔 직전 신호(galpi_states.last_signals)를 읽는다. 없거나 모양이 틀리면 null */
export function readStoredSignals(value: unknown): MoveSignals | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  return Object.fromEntries(SIGNAL_KEYS.map((key) => [key, row[key] === true])) as unknown as MoveSignals;
}

/** 저장할 직전 신호 — 수를 고르는 데 쓰는 다섯 칸만 */
export function storedSignals(signals: MoveSignals): Record<(typeof SIGNAL_KEYS)[number], boolean> {
  return Object.fromEntries(SIGNAL_KEYS.map((key) => [key, signals[key]])) as Record<(typeof SIGNAL_KEYS)[number], boolean>;
}

/** 사용자가 이야기를 들려주는 중 — 이때는 맺기·구독 이야기·횟수 닫기를 하지 않는다 (4.2 우선순위) */
export function isSharing(signals: MoveSignals | null): boolean {
  return !!signals && (signals.opened || signals.wantsMore);
}

/** 이 수의 말은 질문으로 끝난다 — 반응만·맺기는 질문 없이 끝낸다 */
export function movesAsks(move: Move): boolean {
  return move !== 'react' && move !== 'close';
}

/**
 * 이번 수를 고른다 — 위에서부터 처음 맞는 것 (4.2 의 표와 우선순위: 위기 > 이야기 중 > 고정 수 > 표 > 구독 이야기).
 * 위기와 고정 수(말 놓기, 조건·실용 버튼)는 이 함수 밖에서 다룬다
 */
export function chooseMove(input: MoveInput): Move {
  const agent = POLICY.galpi.agent;
  const shortAnswer = !input.choiceAnswer && input.batchChars <= agent.shortAnswerChars;
  const choiceOrShift: Move = input.turnsSinceChoice >= agent.minTurnsBetweenChoices ? 'choice' : 'shift';
  const signals = input.signals;

  if (input.sensitiveJustNow) return 'react';
  if (isSharing(signals)) return 'follow';
  if (input.limitClose) return 'close';
  if (input.skipped) return 'shift';

  if (input.phase === 'first_day') {
    // 맺기는 짧은 답에서만 — 긴 말은 이야기를 꺼낸 것이라 자르지 않는다 (설계 2장)
    if (input.firstDayCloseDue && shortAnswer) return 'close';
    if (input.followUpCount >= agent.firstDayMaxFollowUps && shortAnswer) return choiceOrShift;
    return 'follow';
  }

  if (signals?.closingWords || input.galpiQuestionStreak >= agent.questionStreakForReact || input.lateNight) return 'react';
  // 신호는 직전 턴에 읽은 것이라 한 턴 늦다 — 이번에 긴 말을 꺼냈으면 맺지 않는다 (실제 GPT-6 Luna 평가 12-13)
  // 직전 턴이 맺기·반응(질문 연속 0)이었으면 이미 맺은 것 — 다시 맺지 않고 다른 화제로 옮긴다 (실제 평가 12-13)
  if (signals?.topicDone && shortAnswer) return input.galpiQuestionStreak > 0 ? 'close' : 'shift';
  const canFollow = input.followUpCount < agent.maxFollowUps;
  if (canFollow && (signals?.newFact || !shortAnswer)) return 'follow';
  if (input.shortAnswerStreak >= 2) return choiceOrShift;
  if (input.pitchDue) return 'pitch';
  return 'shift';
}
