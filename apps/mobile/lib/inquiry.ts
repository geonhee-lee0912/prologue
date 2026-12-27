import { ErrorCode, type InquiryInput, type InquiryKind, isEmailAddress, type SignedInInquiryKind, type SignedOutInquiryKind, type SuspensionReason } from '@prologue/shared';
import { ApiError, api } from './api';
import { authStorage } from './auth-storage';
import { refreshAccessToken } from './profile-server-live';

/**
 * 문의 보내기 (운영자 결정 2026-12-27). 로그인한 사람은 내 계정으로, 로그인하지 못한 사람은 로그인을 거절당하며 받은 확인표로 보낸다.
 * 확인표는 화면 주소에 싣지 않고 앱이 켜져 있는 동안만 들고 있는다
 */
export type InquiryPass = { kind: 'account'; reason: SuspensionReason; pass?: string } | { kind: 'login'; pass?: string };

let held: InquiryPass | null = null;
export const holdInquiryPass = (pass: InquiryPass): void => { held = pass; };
export function heldInquiryPass<K extends InquiryKind>(kind: K): Extract<InquiryPass, { kind: K }> | null {
  return held?.kind === kind ? held as Extract<InquiryPass, { kind: K }> : null;
}

/** expired — 확인표가 없거나 시간이 지났다. 다시 로그인해 받아야 한다 */
export type SendInquiryResult = 'ok' | 'email' | 'login' | 'expired' | 'limit' | 'failed';

type Deps = {
  getAccessToken: () => Promise<string | null>;
  refreshAccessToken: () => Promise<string | null>;
  send: (token: string, kind: SignedInInquiryKind, input: InquiryInput) => Promise<unknown>;
  sendSignedOut: (pass: string, input: InquiryInput) => Promise<unknown>;
};

const live: Deps = {
  getAccessToken: authStorage.getAccessToken,
  refreshAccessToken,
  send: (token, kind, input) => api.sendInquiry(token, kind, input),
  sendSignedOut: (pass, input) => api.sendSignedOutInquiry(pass, input),
};

const isSignedOut = (kind: InquiryKind): kind is SignedOutInquiryKind => kind === 'account' || kind === 'login';
const isExpired = (error: unknown) => error instanceof ApiError && error.status === 401;

/** throw 하지 않는다 — 실패는 이유로 돌려준다 */
export async function sendInquiry(kind: InquiryKind, { body, email }: InquiryInput, deps: Deps = live): Promise<SendInquiryResult> {
  const input = { body: body.trim(), email: email.trim() };
  if (!isEmailAddress(input.email)) return 'email';
  try {
    if (isSignedOut(kind)) {
      const pass = heldInquiryPass(kind)?.pass;
      if (!pass) return 'expired';
      await deps.sendSignedOut(pass, input);
      return 'ok';
    }
    const token = await deps.getAccessToken();
    if (!token) return 'login';
    // 접근 토큰은 15분이면 끝난다 — 로그인을 이어 한 번만 더 보낸다
    await deps.send(token, kind, input).catch(async error => {
      const fresh = isExpired(error) ? await deps.refreshAccessToken() : null;
      if (!fresh) throw error;
      return deps.send(fresh, kind, input);
    });
    return 'ok';
  } catch (error) {
    if (isExpired(error)) return isSignedOut(kind) ? 'expired' : 'login';
    if (error instanceof ApiError && error.code === ErrorCode.DAILY_LIMIT_REACHED) return 'limit';
    return 'failed';
  }
}
