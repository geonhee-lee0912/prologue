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
  /** closed — 정지되거나 탈퇴한 계정. 남은 로그인을 지우고 처음 온 사람처럼 시작한다 (운영자 2026-12-27) */
  | { kind: 'guest' | 'expired' | 'closed' | 'error' };

const refused = (error: unknown, code: string) => error instanceof ApiError && error.code === code;

/** refresh — 401 이면 로그인을 새로 이어 한 번 더 묻는다(접근 토큰은 15분). 이을 수 없으면 null 이나 까닭이 담긴 오류 */
export async function readSessionEntry(readToken: () => Promise<string | null>,
  fetchStatus: (token: string) => Promise<Pick<OnboardingStatus, 'nextStep'>>, returnTo?: string,
  refresh?: () => Promise<string | null>): Promise<SessionEntry> {
  try {
    const token = await readToken();
    if (!token) return { kind: 'guest' };
    const status = await fetchStatus(token).catch(async error => {
      const fresh = sessionReadFailure(error) === 'expired' ? await refresh?.() : null;
      if (!fresh) throw error;
      return fetchStatus(fresh);
    });
    const step = status?.nextStep;
    if (step === 'completed') return { kind: 'ready', destination: routeForStep(step, returnTo) };
    if (typeof step === 'string' && Object.hasOwn(stepLabels, step)) return { kind: 'pending', step };
    return { kind: 'error' };
  } catch (error) {
    if (refused(error, ErrorCode.ACCOUNT_SUSPENDED) || refused(error, ErrorCode.ACCOUNT_WITHDRAWN)) return { kind: 'closed' };
    return { kind: error instanceof ApiError && error.status === 403 ? 'expired' : sessionReadFailure(error) };
  }
}
