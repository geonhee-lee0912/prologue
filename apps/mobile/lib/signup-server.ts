import { CONSENT_VERSION, ErrorCode, SIGNUP_CONSENT_TYPES, type SuspensionReason, toSuspensionReason } from '@prologue/shared';
import { signupDocumentIds, signupDocuments, type SignupDocument } from '../domain/signup-documents';
import { ApiError, type api, type ConsentItem } from './api';
import { callbackFor, type MockIdentityInput } from './identity-verification';
import type { SocialCredential, SocialProvider } from './social-auth';

/**
 * 가입을 서버에 잇는 순서 (가입 연결 설계 6.2) — 화면은 결과의 kind 만 보고 다음 화면·문구를 고른다
 * 계정 고르기 → startSignup(이미 가입했으면 바로 로그인) → 동의 → 본인인증 → finishIdentity
 */
export type SignupDeps = {
  api: Pick<typeof api, 'loginKakao' | 'loginApple' | 'identityComplete'>;
  setTokens: (accessToken: string, refreshToken: string) => Promise<void>;
  setIdentityResult: (result: { gender: 'male' | 'female'; birthYear: number }) => void;
  /** 이 기기에 남은 앞 계정의 프로필·사진 ID 를 비운다 — 같은 기기에서 다른 계정으로 들어갈 때 섞이지 않게 */
  resetAccount: () => void;
};

/** 약관 화면의 체크 → 서버에 남기는 동의 네 개. 광고는 체크하지 않아도 agreed:false 로 보낸다 */
export function signupConsents(checked: SignupDocument[]): ConsentItem[] {
  return signupDocumentIds.map(id => ({
    type: SIGNUP_CONSENT_TYPES[id],
    required: signupDocuments[id].required,
    agreed: checked.includes(id),
    version: CONSENT_VERSION,
  }));
}

const NOT_REGISTERED: string[] = [ErrorCode.KAKAO_NOT_REGISTERED, ErrorCode.APPLE_NOT_REGISTERED];

/** 정지된 계정 — 사유의 갈래와, 로그인하지 않고 문의할 때 쓸 확인표 */
export type Suspended = { kind: 'suspended'; reason: SuspensionReason; pass?: string };

const detail = (e: ApiError, key: string): unknown => (e.details as Record<string, unknown> | undefined)?.[key];
function inquiryPass(e: ApiError): string | undefined {
  const pass = detail(e, 'inquiryPass');
  return typeof pass === 'string' ? pass : undefined;
}
const suspended = (e: ApiError): Suspended => ({ kind: 'suspended', reason: toSuspensionReason(detail(e, 'reason')), pass: inquiryPass(e) });

/** 고른 계정으로 먼저 로그인해 본다 — 가입한 적이 없을 때만 동의로 간다 */
export async function startSignup(deps: SignupDeps, credential: SocialCredential): Promise<{ kind: 'loggedIn' | 'consent' } | Suspended> {
  try {
    const res = credential.provider === 'kakao'
      ? await deps.api.loginKakao(credential.token)
      : await deps.api.loginApple(credential.token);
    deps.resetAccount();
    await deps.setTokens(res.accessToken, res.refreshToken);
    return { kind: 'loggedIn' };
  } catch (e) {
    if (e instanceof ApiError && NOT_REGISTERED.includes(e.code)) return { kind: 'consent' };
    if (e instanceof ApiError && e.code === ErrorCode.ACCOUNT_SUSPENDED) return suspended(e);
    throw e;
  }
}

/** joined — 이미 provider 쪽 계정으로 가입한 사람이다. 그 계정으로 로그인하게 한다 */
export type FinishIdentityResult = { kind: 'ok'; isNewUser: boolean } | { kind: 'joined'; provider: SocialProvider; pass?: string } | Suspended | { kind: 'underage' | 'onHold' | 'expired' | 'network' | 'failed' };

/** 본인인증 결과로 가입을 끝낸다. 실패해도 같은 sessionId 로 다시 부르면 된다 — 서버는 같은 세션에 같은 결과를 준다 */
export async function finishIdentity(
  deps: SignupDeps,
  { sessionId, input, checked }: { sessionId: string; input: MockIdentityInput; checked: SignupDocument[] },
): Promise<FinishIdentityResult> {
  try {
    const res = await deps.api.identityComplete(sessionId, callbackFor(input), signupConsents(checked));
    deps.resetAccount();
    await deps.setTokens(res.accessToken, res.refreshToken);
    deps.setIdentityResult({ gender: input.gender, birthYear: input.birthYear });
    return { kind: 'ok', isNewUser: res.isNewUser };
  } catch (e) {
    if (!(e instanceof ApiError)) return { kind: 'network' };
    if (e.code === ErrorCode.AGE_NOT_ELIGIBLE) return { kind: 'underage' };
    if (e.code === ErrorCode.ACCOUNT_SUSPENDED) return suspended(e);
    if (e.code === ErrorCode.ALREADY_JOINED) {
      const provider = detail(e, 'provider');
      if (provider === 'kakao' || provider === 'apple') return { kind: 'joined', provider, pass: inquiryPass(e) };
    }
    if (e.code === ErrorCode.REJOIN_ON_HOLD) return { kind: 'onHold' };
    if (e.code === ErrorCode.OTP_INVALID) return { kind: 'expired' };
    return { kind: 'failed' };
  }
}
