/**
 * 카카오·Apple 로그인 창구 — 화면은 이 인터페이스만 부른다 (AGENTS.md 5장: 외부 SDK 직접 호출 금지)
 *
 * 지금은 모의 구현이다. 실제 연결에는 카카오 개발자 콘솔·Apple Developer 등록(운영자 승인),
 * 개발 빌드(Expo Go 불가), 서버의 Apple 토큰 검증 창구가 필요하다 (BACKLOG 6절)
 *
 * 개발 빌드에서는 테스트 계정 1~5 를 고른다 — 같은 번호는 늘 같은 계정이라 가입 뒤 다시 로그인할 수 있다 (가입 연결 설계 6.1)
 */
export type SocialProvider = 'kakao' | 'apple';

export type SocialCredential = { provider: SocialProvider; token: string };

export const TEST_ACCOUNT_COUNT = 5;

export interface SocialAuth {
  signIn(provider: SocialProvider, testAccount?: number): Promise<SocialCredential>;
}

export const socialAuth: SocialAuth = {
  async signIn(provider, testAccount) {
    if (testAccount === undefined) return { provider, token: `mock_${provider}_${Date.now()}` };
    if (!Number.isInteger(testAccount) || testAccount < 1 || testAccount > TEST_ACCOUNT_COUNT) {
      throw new Error('테스트 계정은 1~5 번이에요.');
    }
    return { provider, token: `mock_${provider}_tester${testAccount}` };
  },
};

/** 개발 빌드인가 — 테스트 계정·모의 본인인증 화면은 개발 빌드에서만 만든다 */
export const isDevBuild = (): boolean => typeof __DEV__ !== 'undefined' && __DEV__;
