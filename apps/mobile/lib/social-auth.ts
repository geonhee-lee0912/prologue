/**
 * 카카오·Apple 로그인 창구 — 화면은 이 인터페이스만 부른다 (AGENTS.md 5장: 외부 SDK 직접 호출 금지)
 *
 * 지금은 모의 구현이다. 실제 연결에는 카카오 개발자 콘솔·Apple Developer 등록(운영자 승인),
 * 개발 빌드(Expo Go 불가), 서버의 Apple 토큰 검증 창구가 필요하다 (BACKLOG 6절)
 */
export type SocialProvider = 'kakao' | 'apple';

export type SocialCredential = { provider: SocialProvider; token: string };

export interface SocialAuth {
  signIn(provider: SocialProvider): Promise<SocialCredential>;
}

export const socialAuth: SocialAuth = {
  async signIn(provider) {
    return { provider, token: `mock_${provider}_${Date.now()}` };
  },
};
