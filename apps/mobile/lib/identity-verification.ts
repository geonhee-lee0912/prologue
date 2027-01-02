/**
 * 본인인증 창구 — 지금은 모의(개발 빌드 전용). 실제 업체(포트원 V2)는 운영자의 업체 결정 뒤 (가입 연결 설계 6.3)
 *
 * 모의 인증은 이름·생년월일·성별을 받아 서버 모의 업체가 읽는 JSON 을 만든다.
 * 휴대폰 번호는 이름에서 정해진다 — 같은 이름은 같은 사람(서버의 같은 사람 판정과 맞춘다).
 */
/** birthDate — 'YYYY-MM-DD' */
export type MockIdentityInput = { name: string; birthDate: string; gender: 'male' | 'female' };

/** 이름에서 정해지는 모의 휴대폰 번호 (+8210 + 8자리) */
export function mockPhoneFor(name: string): string {
  let hash = 0x811c9dc5;
  for (const ch of name.trim()) {
    hash ^= ch.codePointAt(0)!;
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return '+8210' + String(hash % 100_000_000).padStart(8, '0');
}

/** 서버 모의 업체에 넘기는 결과 */
export function callbackFor(input: MockIdentityInput): string {
  return JSON.stringify({ phoneNumber: mockPhoneFor(input.name), name: input.name.trim(), birthYear: Number(input.birthDate.slice(0, 4)), birthDate: input.birthDate, gender: input.gender });
}
