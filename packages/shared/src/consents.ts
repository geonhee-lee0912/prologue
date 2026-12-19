/**
 * 동의 종류 — UserConsent.consentType 값 (CLAUDE.md 10.2b·10.2c)
 * terms_of_service·privacy_policy 는 가입 화면이 보내 서버가 그대로 저장하는 값이다. 바꾸면 이미 저장된 행을 못 찾는다
 */
export const CONSENT_TYPES = {
  TERMS_OF_SERVICE: 'terms_of_service',
  PRIVACY: 'privacy_policy',
  SENSITIVE_INFO: 'sensitive_info',
  CROSS_BORDER_TRANSFER: 'cross_border_transfer',
  /** 광고성 메시지 수신(선택) — 동의·거절 모두 행으로 남긴다 */
  MARKETING: 'marketing',
  /** 프로필에 종교·정치 성향을 등록하는 항목 동의 — 거두면 그 칸을 지운다 (가입 연결 설계 5.2 규칙 5) */
  PROFILE_RELIGION: 'profile_religion',
  PROFILE_POLITICAL_VIEW: 'profile_political_view',
} as const;

export type ConsentType = (typeof CONSENT_TYPES)[keyof typeof CONSENT_TYPES];

/**
 * 갈피와 이야기하려면 필요한 별도 동의 — 대화에 민감정보가 섞인다 (CLAUDE.md 10.2b)
 * AI API(국외)로 보내는 것은 동의가 아니라 처리 위탁으로 처리방침에 공개한다 (운영자 결정 12-06, 10.2c).
 * cross_border_transfer 는 이미 저장된 행을 읽으려고 종류로만 남긴다
 */
export const AI_REQUIRED_CONSENTS: readonly ConsentType[] = [CONSENT_TYPES.SENSITIVE_INFO];

/** 가입에 꼭 필요한 동의 — 앱이 보낸 required 표시는 믿지 않고 서버가 이 목록으로 확인한다 (가입 연결 설계 6.2) */
export const SIGNUP_REQUIRED_CONSENTS: readonly ConsentType[] = [
  CONSENT_TYPES.TERMS_OF_SERVICE, CONSENT_TYPES.PRIVACY, CONSENT_TYPES.SENSITIVE_INFO,
];

/** 동의 문안 버전 — 문안이 확정되면 바꾼다. 그 전 동의는 이 값으로 구분된다 */
export const CONSENT_VERSION = '2026-12-draft';

/** 가입 화면의 약관 항목 → 저장하는 동의 종류 */
export const SIGNUP_CONSENT_TYPES = {
  terms: CONSENT_TYPES.TERMS_OF_SERVICE,
  privacy: CONSENT_TYPES.PRIVACY,
  sensitive: CONSENT_TYPES.SENSITIVE_INFO,
  advertising: CONSENT_TYPES.MARKETING,
} as const satisfies Record<'terms' | 'privacy' | 'sensitive' | 'advertising', ConsentType>;

/** 가입 때 받을 수 있는 동의 종류인가 — 프로필 항목 동의 등은 가입 요청으로 받지 않는다 */
export const isSignupConsentType = (type: string): boolean =>
  (Object.values(SIGNUP_CONSENT_TYPES) as string[]).includes(type);
