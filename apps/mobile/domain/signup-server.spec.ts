import { CONSENT_VERSION, ErrorCode } from '@prologue/shared';
import { describe, expect, it } from 'vitest';
import { ApiError, type AuthResponse } from '../lib/api';
import { callbackFor } from '../lib/identity-verification';
import { finishIdentity, signupConsents, startSignup, type SignupDeps } from '../lib/signup-server';

const auth = (isNewUser = true): AuthResponse => ({ accessToken: 'a', refreshToken: 'r', isNewUser, identityVerified: true, nextStep: isNewUser ? 'basic_profile' : 'completed' });
const input = { name: '지은', birthYear: 1995, gender: 'female' as const };

function deps(over: Partial<SignupDeps['api']> = {}) {
  const calls: { complete: unknown[][]; tokens: string[][]; identity: unknown[]; order: string[] } = { complete: [], tokens: [], identity: [], order: [] };
  const d: SignupDeps = {
    api: {
      loginKakao: async () => { throw new ApiError(ErrorCode.KAKAO_NOT_REGISTERED, '', 404); },
      loginApple: async () => { throw new ApiError(ErrorCode.APPLE_NOT_REGISTERED, '', 404); },
      identityComplete: async (...args) => { calls.complete.push(args); return auth(); },
      ...over,
    },
    setTokens: async (a, r) => { calls.tokens.push([a, r]); calls.order.push('tokens'); },
    setIdentityResult: result => { calls.identity.push(result); calls.order.push('identity'); },
    resetAccount: () => { calls.order.push('reset'); },
  };
  return { d, calls };
}

describe('가입을 서버에 잇기 (가입 연결 설계 6.2)', () => {
  it('다른 계정으로 들어가기 전에 이 기기에 남은 앞 계정의 프로필을 비운다 — 로그인', async () => {
    const { d, calls } = deps({ loginKakao: async () => auth(false) });
    await startSignup(d, { provider: 'kakao', token: 't' });
    expect(calls.order).toEqual(['reset', 'tokens']);
  });

  it('다른 계정으로 들어가기 전에 이 기기에 남은 앞 계정의 프로필을 비운다 — 가입', async () => {
    const { d, calls } = deps();
    await finishIdentity(d, { sessionId: 's', input, checked: ['terms', 'privacy', 'sensitive'] });
    expect(calls.order).toEqual(['reset', 'tokens', 'identity']);
  });

  it('가입이 실패하면 기기의 프로필을 비우지 않는다', async () => {
    const { d, calls } = deps({ identityComplete: async () => { throw new ApiError(ErrorCode.AGE_NOT_ELIGIBLE, '', 400); } });
    await finishIdentity(d, { sessionId: 's', input, checked: [] });
    expect(calls.order).toEqual([]);
  });

  it('동의 네 개가 서버 종류·버전으로 간다(광고 미체크면 agreed:false)', () => {
    expect(signupConsents(['terms', 'privacy', 'sensitive'])).toEqual([
      { type: 'terms_of_service', required: true, agreed: true, version: CONSENT_VERSION },
      { type: 'privacy_policy', required: true, agreed: true, version: CONSENT_VERSION },
      { type: 'sensitive_info', required: true, agreed: true, version: CONSENT_VERSION },
      { type: 'marketing', required: false, agreed: false, version: CONSENT_VERSION },
    ]);
    expect(signupConsents(['terms', 'privacy', 'sensitive', 'advertising'])[3].agreed).toBe(true);
  });

  it('이미 가입한 계정으로 시작하면 바로 로그인', async () => {
    const { d, calls } = deps({ loginKakao: async () => auth(false) });
    expect(await startSignup(d, { provider: 'kakao', token: 't' })).toEqual({ kind: 'loggedIn' });
    expect(calls.tokens).toEqual([['a', 'r']]);
  });

  it('미가입이면 동의로', async () => {
    const { d, calls } = deps();
    expect(await startSignup(d, { provider: 'kakao', token: 't' })).toEqual({ kind: 'consent' });
    expect(await startSignup(d, { provider: 'apple', token: 't' })).toEqual({ kind: 'consent' });
    expect(calls.tokens).toEqual([]);
  });

  it('로그인 시도가 다른 이유로 실패하면 그대로 던진다', async () => {
    const { d } = deps({ loginKakao: async () => { throw new TypeError('Network request failed'); } });
    await expect(startSignup(d, { provider: 'kakao', token: 't' })).rejects.toThrow('Network');
  });

  it('정지된 계정은 로그인할 때도, 다른 계정으로 다시 가입하려 할 때도 suspended', async () => {
    const refuse = async () => { throw new ApiError(ErrorCode.ACCOUNT_SUSPENDED, '', 403, { reason: 'profile', inquiryPass: 'p' }); };
    const { d, calls } = deps({ loginKakao: refuse, identityComplete: refuse });
    expect(await startSignup(d, { provider: 'kakao', token: 't' })).toEqual({ kind: 'suspended', reason: 'profile', pass: 'p' });
    expect(await finishIdentity(d, { sessionId: 's', input, checked: [] })).toEqual({ kind: 'suspended', reason: 'profile', pass: 'p' });
    expect(calls.order).toEqual([]);
  });

  it('사유나 확인표가 없는 응답이면 그 밖의 사유로 둔다', async () => {
    const { d } = deps({ loginKakao: async () => { throw new ApiError(ErrorCode.ACCOUNT_SUSPENDED, '', 403); } });
    expect(await startSignup(d, { provider: 'kakao', token: 't' })).toEqual({ kind: 'suspended', reason: 'other', pass: undefined });
  });

  it('확인이 끝나지 않아 재가입이 미뤄지면 onHold', async () => {
    const { d, calls } = deps({ identityComplete: async () => { throw new ApiError(ErrorCode.REJOIN_ON_HOLD, '', 403); } });
    expect(await finishIdentity(d, { sessionId: 's', input, checked: [] })).toEqual({ kind: 'onHold' });
    expect(calls.order).toEqual([]);
  });

  it('이미 다른 계정으로 가입했으면 가입한 쪽을 돌려주고 로그인하지 않는다', async () => {
    const { d, calls } = deps({ identityComplete: async () => { throw new ApiError('ALREADY_JOINED', '', 409, { provider: 'kakao', inquiryPass: 'p' }); } });
    expect(await finishIdentity(d, { sessionId: 's', input, checked: [] })).toEqual({ kind: 'joined', provider: 'kakao', pass: 'p' });
    expect(calls.order).toEqual([]);
  });

  it('가입한 쪽을 알 수 없는 응답이면 failed — 엉뚱한 버튼을 내밀지 않는다', async () => {
    const { d } = deps({ identityComplete: async () => { throw new ApiError('ALREADY_JOINED', '', 409); } });
    expect(await finishIdentity(d, { sessionId: 's', input, checked: [] })).toEqual({ kind: 'failed' });
  });

  it('19세 미만은 underage', async () => {
    const { d } = deps({ identityComplete: async () => { throw new ApiError(ErrorCode.AGE_NOT_ELIGIBLE, '', 403); } });
    expect(await finishIdentity(d, { sessionId: 's', input, checked: [] })).toEqual({ kind: 'underage' });
  });

  it('세션 만료는 expired', async () => {
    const { d } = deps({ identityComplete: async () => { throw new ApiError(ErrorCode.OTP_INVALID, '', 400); } });
    expect(await finishIdentity(d, { sessionId: 's', input, checked: [] })).toEqual({ kind: 'expired' });
  });

  it('네트워크 실패는 network 이고 다시 하면 같은 세션으로 보낸다', async () => {
    let first = true;
    const { d, calls } = deps({
      identityComplete: async (...args) => {
        calls.complete.push(args);
        if (first) { first = false; throw new TypeError('Network request failed'); }
        return auth();
      },
    });
    const job = { sessionId: 's1', input, checked: ['terms', 'privacy', 'sensitive'] as const };
    expect(await finishIdentity(d, { ...job, checked: [...job.checked] })).toEqual({ kind: 'network' });
    expect(await finishIdentity(d, { ...job, checked: [...job.checked] })).toEqual({ kind: 'ok', isNewUser: true });
    expect(calls.complete.map(c => c[0])).toEqual(['s1', 's1']);
    expect(calls.complete[1][1]).toBe(callbackFor(input));
  });

  it('그 밖의 서버 오류는 failed', async () => {
    const { d } = deps({ identityComplete: async () => { throw new ApiError(ErrorCode.REQUIRED_CONSENT_MISSING, '', 400); } });
    expect(await finishIdentity(d, { sessionId: 's', input, checked: [] })).toEqual({ kind: 'failed' });
  });

  it('성공하면 토큰을 저장하고 성별·출생연도를 넘긴다', async () => {
    const { d, calls } = deps();
    expect(await finishIdentity(d, { sessionId: 's', input, checked: [] })).toEqual({ kind: 'ok', isNewUser: true });
    expect(calls.tokens).toEqual([['a', 'r']]);
    expect(calls.identity).toEqual([{ gender: 'female', birthYear: 1995 }]);
  });

  it('기존 사용자(isNewUser:false)면 그 사실을 돌려준다', async () => {
    const { d } = deps({ identityComplete: async () => auth(false) });
    expect(await finishIdentity(d, { sessionId: 's', input, checked: [] })).toEqual({ kind: 'ok', isNewUser: false });
  });
});
