import { describe, expect, it } from 'vitest';
import { socialAuth } from '../lib/social-auth';

describe('모의 계정 로그인 (가입 연결 설계 6.1)', () => {
  it('테스트 계정은 같은 번호면 같은 토큰', async () => {
    expect(await socialAuth.signIn('kakao', 2)).toEqual(await socialAuth.signIn('kakao', 2));
    expect((await socialAuth.signIn('kakao', 2)).token).toBe('mock_kakao_tester2');
    expect(await socialAuth.signIn('kakao', 1)).not.toEqual(await socialAuth.signIn('kakao', 2));
  });

  it('카카오와 Apple 토큰은 다르다', async () => {
    expect((await socialAuth.signIn('apple', 1)).token).not.toBe((await socialAuth.signIn('kakao', 1)).token);
  });

  it('테스트 계정은 1~5 번만', async () => {
    await expect(socialAuth.signIn('kakao', 6)).rejects.toThrow();
  });
});
