/**
 * 갈피 대화의 무료·구독 차이 (컨셉 v2 5.2)
 *
 * - 구독·체험 중: 내가 언제든 갈피에게 말을 건다
 * - 무료: 갈피가 정해진 때에 묻고 내가 짧게 답한다. 나를 알리는 대화(인터뷰)와
 *   소개가 굴러가는 데 필요한 대화(만남 뒤 이야기, 갈피가 먼저 건 말)는 무료에도 열린다
 */
import { POLICY } from '@prologue/shared/policy';
import { askedMeeting } from './actions';
import { gathering } from './launch';
import type { AppState } from './types';

export type GalpiChatMode = 'open' | 'answer' | 'listen';
type Access = { galpiChatAccess: 'trial' | 'expired' | 'member'; trialEndsAt: number | null; launch?: AppState['launch'] };

export function chatsFreely(state: Access, now: Date): boolean {
  // 소개가 열리기 전에는 누구나 무료로 자유롭게 대화한다 (컨셉 v2 8장)
  if (state.launch && gathering({ launch: state.launch })) return true;
  return state.galpiChatAccess === 'member'
    || (state.galpiChatAccess === 'trial' && state.trialEndsAt !== null && +now < state.trialEndsAt);
}

/** 갈피가 물어보고 내 답을 기다리는 중인가 */
export function galpiAwaitsAnswer(state: AppState, now: Date): boolean {
  if (state.firstRunDone && !state.interview.completed) return true;
  if (askedMeeting(state, now)) return true;
  // 내가 마지막으로 말한 뒤에 갈피가 물은 말이 있으면 답할 수 있다
  const lastMine = state.galpiMessages.findLastIndex(m => m.from === 'me');
  return state.galpiMessages.slice(lastMine + 1).some(m => m.kind === 'text' && m.from === 'galpi' && !!m.asks);
}

export function galpiChatMode(state: AppState & Access, now: Date): GalpiChatMode {
  if (chatsFreely(state, now)) return 'open';
  return galpiAwaitsAnswer(state, now) ? 'answer' : 'listen';
}

/** 무료 답은 짧게 — 넘는 부분은 보내지 않는다 */
export const freeAnswer = (text: string) => text.trim().slice(0, POLICY.galpi.freeAnswerMaxChars);
