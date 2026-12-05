import { ApiError, sessionReadFailure, type OnboardingStatus, type OnboardingStep } from './api';

type PendingStep = Exclude<OnboardingStep, 'completed'>;
export const stepLabels: Record<PendingStep, string> = {
  identity_verification: '본인인증', face_verification: '얼굴 인증', age_check: '나이 확인',
  relationship_survey: '관계 설문', manner_pledge: '매너 서약', single_pledge: '싱글 서약', profile_intro: '내 소개',
};

export function routeForStep(step: 'completed', returnTo?: string): '/friends' | '/my/j03-verifications';
export function routeForStep(step: PendingStep, returnTo?: string): '/my/j03-verifications?entry=onboarding' | null;
export function routeForStep(step: OnboardingStep, returnTo?: string) {
  if (step === 'completed') return returnTo === 'verification' ? '/my/j03-verifications' : '/friends';
  if (['identity_verification', 'face_verification', 'age_check'].includes(step)) return '/my/j03-verifications?entry=onboarding';
  return null;
}

export type SessionEntry =
  | { kind: 'ready'; destination: '/friends' | '/my/j03-verifications' }
  | { kind: 'pending'; step: PendingStep }
  | { kind: 'guest' | 'expired' | 'denied' | 'error' };

export async function readSessionEntry(readToken: () => Promise<string | null>,
  fetchStatus: (token: string) => Promise<Pick<OnboardingStatus, 'nextStep'>>, returnTo?: string): Promise<SessionEntry> {
  try {
    const token = await readToken();
    if (!token) return { kind: 'guest' };
    const step = (await fetchStatus(token))?.nextStep;
    if (step === 'completed') return { kind: 'ready', destination: routeForStep(step, returnTo) };
    if (typeof step === 'string' && Object.hasOwn(stepLabels, step)) return { kind: 'pending', step };
    return { kind: 'error' };
  } catch (error) {
    return { kind: error instanceof ApiError && error.status === 403 ? 'denied' : sessionReadFailure(error) };
  }
}
