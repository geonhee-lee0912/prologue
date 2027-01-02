import { describe, expect, it } from 'vitest';
import { callbackFor, mockPhoneFor } from '../lib/identity-verification';

describe('모의 본인인증 (가입 연결 설계 6.3)', () => {
  it('같은 이름은 같은 휴대폰 번호', () => {
    expect(mockPhoneFor('지은')).toBe(mockPhoneFor('지은'));
    expect(mockPhoneFor('지은')).not.toBe(mockPhoneFor('하루'));
  });

  it('번호는 +8210 으로 시작하는 13자리', () => {
    for (const name of ['지은', '하루', 'a', '']) expect(mockPhoneFor(name)).toMatch(/^\+8210\d{8}$/);
  });

  it('모의 인증 결과는 서버가 읽는 JSON — 번호는 이름에서', () => {
    expect(JSON.parse(callbackFor({ name: '지은', birthDate: '1995-05-17', gender: 'female' })))
      .toEqual({ phoneNumber: mockPhoneFor('지은'), name: '지은', birthYear: 1995, birthDate: '1995-05-17', gender: 'female' });
  });
});
