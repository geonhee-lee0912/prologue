import { describe, expect, it } from 'vitest';
import { signLetterPhoto, verifyLetterPhoto } from './letter-photo-token';

const SECRET = 'test-secret';
const NOW = new Date('2026-12-21T05:00:00Z');
const payload = { letterId: 'intro-1', owner: 'b' as const, n: 1, exp: NOW.getTime() + 60_000 };

describe('편지 사진 표 — 상대 내부 ID 없이 사진을 가리킨다', () => {
  it('서명한 표는 같은 비밀로 풀린다', () => {
    expect(verifyLetterPhoto(SECRET, signLetterPhoto(SECRET, payload), NOW)).toEqual(payload);
  });

  it('고친 표·다른 비밀·기한 지난 표는 풀리지 않는다', () => {
    const token = signLetterPhoto(SECRET, payload);
    expect(verifyLetterPhoto(SECRET, token.slice(0, -2) + (token.endsWith('A') ? 'BB' : 'AA'), NOW)).toBeNull();
    expect(verifyLetterPhoto('other', token, NOW)).toBeNull();
    expect(verifyLetterPhoto(SECRET, token, new Date(payload.exp))).toBeNull();
    expect(verifyLetterPhoto(SECRET, 'garbage', NOW)).toBeNull();
  });

  it('비밀이 없으면 만들지도 풀지도 않는다', () => {
    expect(() => signLetterPhoto('', payload)).toThrow();
    expect(verifyLetterPhoto('', signLetterPhoto(SECRET, payload), NOW)).toBeNull();
  });
});
