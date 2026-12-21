import { createHmac, timingSafeEqual } from 'node:crypto';

/**
 * 편지 속 상대 사진을 가리키는 표 — 편지 ID·어느 쪽(a|b)·몇 번째·기한만 담고 서명한다.
 * 저장소의 서명 주소에는 파일 경로(사용자 내부 ID 로 시작)가 들어가므로 앱에 주지 않는다 (AGENTS.md 10.2, 리뷰 2026-12-21)
 */
export interface LetterPhotoPayload {
  letterId: string;
  owner: 'a' | 'b';
  n: number;
  exp: number;
}

const key = (secret: string) => createHmac('sha256', secret).update('letter-photo').digest();
const sign = (secret: string, body: string) => createHmac('sha256', key(secret)).update(body).digest('base64url');

export function signLetterPhoto(secret: string, payload: LetterPhotoPayload): string {
  if (!secret) throw new Error('letter photo secret missing');
  const body = Buffer.from(JSON.stringify([payload.letterId, payload.owner, payload.n, payload.exp])).toString('base64url');
  return `${body}.${sign(secret, body)}`;
}

export function verifyLetterPhoto(secret: string, token: string, now: Date): LetterPhotoPayload | null {
  if (!secret) return null;
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;
  const expected = Buffer.from(sign(secret, body));
  const given = Buffer.from(mac);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const [letterId, owner, n, exp] = JSON.parse(Buffer.from(body, 'base64url').toString()) as unknown[];
    if (typeof letterId !== 'string' || (owner !== 'a' && owner !== 'b') || !Number.isInteger(n) || typeof exp !== 'number') return null;
    if (exp <= now.getTime()) return null;
    return { letterId, owner, n: n as number, exp };
  } catch {
    return null;
  }
}
