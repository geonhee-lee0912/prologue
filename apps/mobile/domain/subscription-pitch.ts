import { POLICY } from '@prologue/shared/policy';
import { noShowStatus } from './no-show';
import { connectionTicketOutcome } from './ticket-wallet';
import type { AppState, GalpiMessage } from './types';

type Offer = Extract<GalpiMessage, { kind: 'subscriptionOffer' }>;
type PitchState = { galpiChatAccess: 'trial' | 'expired' | 'member'; pitchRestUntil: number | null; galpiMessages: GalpiMessage[] }
  & Partial<Pick<AppState, 'letters' | 'connections' | 'meetings' | 'noShowReports' | 'noShowAppeal'>>;

const DAY = 86_400_000;

/**
 * 가장 최근의 힘든 순간 — 상대가 편지를 넘김, 내 첫 메시지에 답이 없음, 상대가 대화를 끝냄·말없이 사라짐, 상대가 약속에 나오지 않음.
 * 내가 노쇼 알림·소명·멈춤 중이면 지금이 힘든 순간이다 (컨셉 v2 5.2, 운영자 결정 12-06)
 */
export function lastHardMoment(state: PitchState, now: number): number | null {
  const at = new Date(now);
  if (state.noShowReports && noShowStatus({ noShowReports: state.noShowReports, noShowAppeal: state.noShowAppeal ?? null }, at).kind !== 'none') return now;
  const times = [
    ...(state.letters ?? []).filter(l => l.status === 'partnerDeclined').map(l => Math.min(Date.parse(l.expiresAt), now)),
    ...(state.connections ?? []).flatMap(room => {
      if (room.ended && (room.endKind === 'them' || room.endKind === 'faded')) return [Date.parse(room.endedAt ?? '')];
      const outcome = connectionTicketOutcome(room, at);
      return outcome.stage === 'noReply' && outcome.firstFrom === 'me' && outcome.lapsedAt !== undefined ? [outcome.lapsedAt] : [];
    }),
    ...(state.meetings ?? []).filter(m => m.attendance === 'noShow').map(m => Math.min(Date.parse(m.date), now)),
  ].filter(Number.isFinite);
  return times.length ? Math.max(...times) : null;
}

/** 갈피가 지금 구독을 권해도 되는가 — 구독 중이 아니고, 거절 뒤 쉬는 기간이나 힘든 순간 뒤가 아니고, 답하지 않은 권유가 없을 때 (컨셉 v2 5.2) */
export function canPitch(state: PitchState, now: number): boolean {
  if (state.galpiChatAccess === 'member') return false;
  if (state.pitchRestUntil !== null && now < state.pitchRestUntil) return false;
  const hard = lastHardMoment(state, now);
  if (hard !== null && now - hard < POLICY.membership.hardMomentRestDays * DAY) return false;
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
