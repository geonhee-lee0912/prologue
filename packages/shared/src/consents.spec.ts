import { describe, expect, it } from 'vitest';
import { AI_REQUIRED_CONSENTS, CONSENT_TYPES, CONSENT_VERSION, isSignupConsentType, SIGNUP_CONSENT_TYPES, SIGNUP_REQUIRED_CONSENTS } from './consents';

describe('동의 종류', () => {
  // 이미 저장된 행과 맞아야 하는 값이라 못 박는다. terms_of_service·privacy_policy 는
  // 가입 화면(apps/mobile/app/(auth)/a03-login.tsx)이 보내고 서버(auth.service.ts)가 그대로 저장한다.
  it('저장되는 값과 같다', () => {
    expect(CONSENT_TYPES).toEqual({
      TERMS_OF_SERVICE: 'terms_of_service',
      PRIVACY: 'privacy_policy',
      SENSITIVE_INFO: 'sensitive_info',
      CROSS_BORDER_TRANSFER: 'cross_border_transfer',
      MARKETING: 'marketing',
      PROFILE_RELIGION: 'profile_religion',
      PROFILE_POLITICAL_VIEW: 'profile_political_view',
    });
  });

  it('갈피와 이야기하려면 민감정보 별도 동의만 필요하다 — 국외이전은 처리 위탁으로 공개한다 (12-06)', () => {
    expect(AI_REQUIRED_CONSENTS).toEqual(['sensitive_info']);
  });

  it('가입 필수 동의는 세 가지다 — 서버가 직접 확인한다 (가입 연결 설계 6.2)', () => {
    expect(SIGNUP_REQUIRED_CONSENTS).toEqual(['terms_of_service', 'privacy_policy', 'sensitive_info']);
    expect(CONSENT_VERSION).toBe('2026-12-draft');
  });

  it('앱 항목은 서버 종류로 간다', () => {
    expect(SIGNUP_CONSENT_TYPES).toEqual({
      terms: 'terms_of_service', privacy: 'privacy_policy', sensitive: 'sensitive_info', advertising: 'marketing',
    });
  });

  it('가입 동의 종류만 받는다', () => {
    expect(isSignupConsentType('marketing')).toBe(true);
    expect(isSignupConsentType('terms_of_service')).toBe(true);
    expect(isSignupConsentType('profile_religion')).toBe(false);
    expect(isSignupConsentType('cross_border_transfer')).toBe(false);
  });
});
