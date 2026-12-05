import { POLICY } from '@prologue/shared/policy';
import type { GalpiMessage } from './types';

type Offer = Extract<GalpiMessage, { kind: 'subscriptionOffer' }>;
type PitchState = { galpiChatAccess: 'trial' | 'expired' | 'member'; pitchRestUntil: number | null; galpiMessages: GalpiMessage[] };

const DAY = 86_400_000;

/** 갈피가 지금 구독을 권해도 되는가 — 구독 중이 아니고, 거절 뒤 쉬는 기간이 아니고, 답하지 않은 권유가 없을 때 (컨셉 v2 5.2) */
export function canPitch(state: PitchState, now: number): boolean {
  if (state.galpiChatAccess === 'member') return false;
  if (state.pitchRestUntil !== null && now < state.pitchRestUntil) return false;
  return !state.galpiMessages.some(m => m.kind === 'subscriptionOffer' && !m.answer);
}

/** 편지가 왔을 때 체험을 아직 쓰지 않았으면 한 번 알린다 (5.4) */
export function trialOfferAfterLetter(state: PitchState & { trialEndsAt: number | null }, id: string, now: number): Offer | null {
  if (state.galpiChatAccess !== 'trial' || state.trialEndsAt !== null || !canPitch(state, now)) return null;
  return { id, kind: 'subscriptionOffer', from: 'galpi', offer: 'trial', at: new Date(now).toISOString() };
}

/** 권유에 답한다. 거절하면 다시 권하지 않는 날을 정한다 */
export function answerOffer(state: Pick<PitchState, 'galpiMessages'>, id: string, answer: NonNullable<Offer['answer']>, now: number)
  : { galpiMessages: GalpiMessage[]; pitchRestUntil?: number } | null {
  const offer = state.galpiMessages.find(m => m.id === id);
  if (offer?.kind !== 'subscriptionOffer' || offer.answer) return null;
  const galpiMessages = state.galpiMessages.map(m => m.id === id ? { ...offer, answer } : m);
  if (answer === 'accepted') return { galpiMessages };
  return { galpiMessages, pitchRestUntil: now + POLICY.membership.pitchRestDays[answer] * DAY };
}
