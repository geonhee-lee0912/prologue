/**
 * 정지 사유와 문의 (운영자 결정 2026-12-27)
 * 정지된 본인에게는 큰 갈래만 알린다 — 신고가 있었는지, 누가·언제·어떤 말이었는지는 알리지 않는다 (AGENTS.md 10.2)
 */
export const SUSPENSION_REASONS = {
  conversation: { label: '대화', text: '대화 예절에 관한 약속을 지키지 않았어요.' },
  profile: { label: '프로필', text: '프로필이나 사진에 사실과 다른 내용이 있었어요.' },
  single: { label: '싱글 여부', text: '싱글만 이용할 수 있다는 약속을 지키지 않았어요.' },
  money: { label: '금전·광고', text: '돈을 요구하거나 다른 서비스로 이끄는 행동이 있었어요.' },
  other: { label: '그 밖', text: '이용 약속을 지키지 않았어요.' },
} as const;

export type SuspensionReason = keyof typeof SUSPENSION_REASONS;
export const SUSPENSION_REASON_KEYS = Object.keys(SUSPENSION_REASONS) as SuspensionReason[];

/** 저장된 값을 갈래로 — 사유를 고르기 전에 정지됐거나 모르는 값이면 '그 밖' */
export const toSuspensionReason = (value: unknown): SuspensionReason => SUSPENSION_REASON_KEYS.find((key) => key === value) ?? 'other';
export const suspensionReasonText = (value: unknown): string => SUSPENSION_REASONS[toSuspensionReason(value)].text;

/**
 * 문의 종류. account 는 로그인하지 못한 정지된 사람이 확인표로 보낸다.
 * 소개 결정 설명 요청(AGENTS.md 10.2d)은 따로 두지 않고 서비스 이용 문의로 받는다.
 * 가입·로그인 문의는 두지 않는다 — 운영자가 로그인 계정을 바꿔 줄 수 없다 (운영자 2026-12-27)
 */
export const INQUIRY_KINDS = {
  service: '서비스 이용 문의',
  account: '계정 정지 문의',
} as const;

export type InquiryKind = keyof typeof INQUIRY_KINDS;
export type SignedOutInquiryKind = 'account';
export type SignedInInquiryKind = 'service';

export interface InquiryInput {
  body: string;
  /** 답을 받을 이메일 — 답할 때만 쓴다 */
  email: string;
}

/** 답장을 보낼 수 있는 모양인지만 본다. 앱과 서버가 같은 기준을 쓴다 */
export const isEmailAddress = (value: string): boolean => /^[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}$/.test(value.trim()) && value.trim().length <= 254;
