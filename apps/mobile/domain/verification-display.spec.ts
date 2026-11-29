import { describe, expect, it, vi } from 'vitest';
import { ApiError, type MyVerifications } from '../lib/api';
import { fetchVerificationState, verificationStatus } from './verification-display';

const account: MyVerifications = {
  identityVerified: true, identityVerifiedAt: null, ageVerified: true,
  faceMatchStatus: 'pending', faceVerifiedAt: null, employmentVerificationStatus: 'rejected', employmentVerifiedAt: null,
  mannerPledgeAgreed: false, mannerPledgeAgreedAt: null, singlePledgeAgreed: false, singlePledgeAgreedAt: null,
};
describe('내 인증 상태', () => {
  it('게스트는 서버에 요청하지 않고 로그인 전 안내를 본다', async () => {
    const read = vi.fn(async () => account);
    expect(await fetchVerificationState(async () => null, read)).toEqual({ kind: 'guest' });
    expect(read).not.toHaveBeenCalled();
  });

  it('서버에서 받은 제출 상태를 그대로 구분하고 누락 응답은 오류로 다룬다', async () => {
    const key = async () => 'test';
    expect(await fetchVerificationState(key, async () => account)).toEqual({ kind: 'loaded', data: account });
    expect(verificationStatus(account, 'identity')).toBe('verified');
    expect(verificationStatus(account, 'face')).toBe('pending');
    expect(verificationStatus(account, 'employment')).toBe('rejected');
    expect(await fetchVerificationState(key, async () => ({} as MyVerifications))).toEqual({ kind: 'error' });
  });

  it('인증 만료와 조회 실패를 구분하고 읽기 자체가 실패해도 대기를 끝낸다', async () => {
    expect(await fetchVerificationState(async () => 'test', async () => { throw new ApiError('expired', '', 401); })).toEqual({ kind: 'expired' });
    expect(await fetchVerificationState(async () => 'test', async () => { throw new Error(); })).toEqual({ kind: 'error' });
    expect(await fetchVerificationState(async () => { throw new Error(); }, async () => account)).toEqual({ kind: 'error' });
  });
});
