import { ErrorCode } from '@prologue/shared';
import { ApiError, sessionReadFailure, type OnboardingStatus, type OnboardingStep } from './api';

type PendingStep = Exclude<OnboardingStep, 'completed'>;
export const stepLabels: Record<PendingStep, string> = {
  identity_verification: '본인인증', basic_profile: '기본 프로필',
};

/** 남은 가입 단계로 바로 이어 간다 — 본인인증 전이면 약관 동의부터, 기본 프로필이 비면 작성 화면 (가입 연결 설계 6.4) */
export function routeForStep(step: 'completed', returnTo?: string): '/friends' | '/my/j03-verifications';
export function routeForStep(step: PendingStep, returnTo?: string): '/a03-login?mode=signup&step=consent' | '/me/write-profile';
export function routeForStep(step: OnboardingStep, returnTo?: string) {
  if (step === 'completed') return returnTo === 'verification' ? '/my/j03-verifications' : '/friends';
  return step === 'identity_verification' ? '/a03-login?mode=signup&step=consent' : '/me/write-profile';
}

export type SessionEntry =
  | { kind: 'ready'; destination: '/friends' | '/my/j03-verifications' }
  | { kind: 'pending'; step: PendingStep }
  /** suspended — 정지된 계정. denied — 그 밖의 접근 제한(탈퇴한 계정) */
  | { kind: 'guest' | 'expired' | 'suspended' | 'denied' | 'error' };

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
    if (error instanceof ApiError && error.code === ErrorCode.ACCOUNT_SUSPENDED) return { kind: 'suspended' };
    return { kind: error instanceof ApiError && error.status === 403 ? 'denied' : sessionReadFailure(error) };
  }
}
