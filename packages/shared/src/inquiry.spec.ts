import { describe, expect, it } from 'vitest';
import { findForbidden } from './copy';
import { INQUIRY_KINDS, isEmailAddress, SUSPENSION_REASONS, suspensionReasonText } from './inquiry';

describe('정지 사유 (운영자 결정 2026-12-27)', () => {
  it('다섯 갈래뿐이고, 신고가 있었는지·누가 알렸는지 짐작할 말이 없다', () => {
    expect(Object.keys(SUSPENSION_REASONS)).toEqual(['conversation', 'profile', 'single', 'money', 'other']);
    for (const { text } of Object.values(SUSPENSION_REASONS)) {
      expect(text).not.toMatch(/신고|상대|누가|언제/);
      expect(findForbidden(text)).toEqual([]);
    }
  });

  it('사유가 없거나 모르는 값이면 그 밖의 문장을 쓴다', () => {
    for (const unknown of [null, undefined, 'toString', 3]) expect(suspensionReasonText(unknown)).toBe(SUSPENSION_REASONS.other.text);
    expect(suspensionReasonText('money')).toBe(SUSPENSION_REASONS.money.text);
  });
});

describe('문의', () => {
  it('종류마다 운영자가 읽을 이름이 있다', () => {
    expect(Object.keys(INQUIRY_KINDS)).toEqual(['service', 'explanation', 'login', 'account']);
  });

  it.each([['a@b.co', true], [' a@b.co ', true], ['a.b+c@d-e.co.kr', true], ['a@b', false], ['a b@c.co', false], ['a@b.co, c@d.co', false], ['a@b.co?bcc=c@d.co', false], ['@b.co', false], ['', false]])('이메일 모양 — "%s" %s', (value, ok) => {
    expect(isEmailAddress(value)).toBe(ok);
  });
});
