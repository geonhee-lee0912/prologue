import { POLICY } from '@prologue/shared/policy';
import { emptyProfile, type SignupProfile } from './signup-profile';
import { localDateKey } from './time';
import type { GalpiMessage, Letter } from './types';

export type IntroductionCriteria = Pick<SignupProfile, 'meetingAreas' | 'longDistance' | 'targetGender' | 'anyAge' | 'minAge' | 'maxAge'>;
export type IntroductionRequest = { id: string; requestedAt: number; kind: 'first' | 'next' };

export function criteriaFrom(p: IntroductionCriteria): IntroductionCriteria {
  return { meetingAreas: [...new Set(p.meetingAreas.map(a => a.trim()).filter(Boolean))],
    longDistance: p.longDistance, targetGender: p.targetGender, anyAge: p.anyAge,
    minAge: p.anyAge ? '' : p.minAge.trim(), maxAge: p.anyAge ? '' : p.maxAge.trim() };
}

export function savedCriteria(state: {
  introductionCriteria: IntroductionCriteria | null;
  signupProfile: SignupProfile | null;
  galpiMessages: GalpiMessage[];
}): IntroductionCriteria {
  if (state.introductionCriteria) return state.introductionCriteria;
  const original = criteriaFrom(state.signupProfile ?? emptyProfile);
  const confirmed = state.galpiMessages.filter(m => m.kind === 'meetingAreaCheck' && m.confirmed).at(-1);
  return confirmed?.kind === 'meetingAreaCheck' && !original.meetingAreas.length
    ? { ...original, meetingAreas: confirmed.areas } : original;
}

export function remainingIntroductions(letters: Letter[], now: Date, member: boolean): number {
  const today = localDateKey(now);
  const delivered = letters.reduce((count, letter) => localDateKey(new Date(letter.sentAt)) === today
    ? count + letter.candidates.length : count, 0);
  return Math.max(0, POLICY.introduction.dailyCapByPlan[member ? 'member' : 'free'] - delivered);
}
