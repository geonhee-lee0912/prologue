import { generateKeyPairSync, sign, type KeyObject } from 'node:crypto';
import { describe, expect, it, vi } from 'vitest';
import { AppleIdentityService } from './apple-identity.service';

const service = (mode?: string) => new AppleIdentityService({ get: () => mode } as never);

describe('Apple 신원 (모의)', () => {
  it('같은 토큰은 같은 ID, 다른 토큰은 다른 ID', async () => {
    const a = await service('mock').getUserInfo('mock_apple_tester1');
    expect(await service().getUserInfo('mock_apple_tester1')).toEqual(a);
    expect(await service('mock').getUserInfo('mock_apple_tester2')).not.toEqual(a);
    expect(a.appleId).toHaveLength(16);
  });
});

// ── 실제 모드: Apple 공개키로 신원 토큰을 검증한다 ──

const AUDIENCES = 'com.example.prologue, com.example.prologue.dev';
const NOW = 1_800_000_000;
const b64 = (value: object | Buffer) => Buffer.from(value instanceof Buffer ? value : JSON.stringify(value)).toString('base64url');

function keyPair(kid: string) {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return { kid, privateKey, jwk: { ...publicKey.export({ format: 'jwk' }), kid, alg: 'RS256', use: 'sig' } };
}

function token(key: { kid: string; privateKey: KeyObject }, claims: Record<string, unknown> = {}, header: Record<string, unknown> = {}) {
  const head = b64({ alg: 'RS256', kid: key.kid, ...header });
  const body = b64({ iss: 'https://appleid.apple.com', aud: 'com.example.prologue', sub: '001234.abcdef.0987', iat: NOW - 10, exp: NOW + 600, ...claims });
  return `${head}.${body}.${b64(sign('RSA-SHA256', Buffer.from(`${head}.${body}`), key.privateKey))}`;
}

function realService(keys: { jwk: object }[][], audiences = AUDIENCES) {
  const answers = [...keys];
  const fetchKeys = vi.fn(async () => ({ keys: (answers.length > 1 ? answers.shift()! : answers[0]).map(k => k.jwk) }));
  const env: Record<string, string | undefined> = { APPLE_IDENTITY_PROVIDER: 'real', APPLE_AUDIENCES: audiences };
  const apple = new AppleIdentityService({ get: (name: string) => env[name] } as never, { fetchKeys, now: () => NOW * 1000 });
  return { apple, fetchKeys };
}

const failed = { code: 'APPLE_AUTH_FAILED', status: 401 };

describe('Apple 신원 (실제)', () => {
  const a = keyPair('key-a');

  it('Apple 이 서명한 토큰이면 sub 를 Apple 사용자 ID 로 쓴다', async () => {
    const { apple } = realService([[a]]);
    expect(await apple.getUserInfo(token(a))).toEqual({ appleId: '001234.abcdef.0987' });
  });

  it('개발용 앱(두 번째 번들 ID)에서 받은 토큰도 받는다', async () => {
    const { apple } = realService([[a]]);
    expect(await apple.getUserInfo(token(a, { aud: 'com.example.prologue.dev' }))).toEqual({ appleId: '001234.abcdef.0987' });
  });

  it('우리 앱이 아닌 곳에서 받은 토큰은 거절한다', async () => {
    const { apple } = realService([[a]]);
    await expect(apple.getUserInfo(token(a, { aud: 'com.other.app' }))).rejects.toMatchObject(failed);
  });

  it('Apple 이 아닌 발급자, 만료된 토큰, 주인 없는 토큰은 거절한다', async () => {
    const { apple } = realService([[a]]);
    await expect(apple.getUserInfo(token(a, { iss: 'https://evil.example' }))).rejects.toMatchObject(failed);
    await expect(apple.getUserInfo(token(a, { exp: NOW - 120 }))).rejects.toMatchObject(failed);
    await expect(apple.getUserInfo(token(a, { sub: '' }))).rejects.toMatchObject(failed);
  });

  it('다른 키로 서명했거나 서명 방식이 RS256 이 아니면 거절한다', async () => {
    const stranger = keyPair('key-a');
    const { apple } = realService([[a]]);
    await expect(apple.getUserInfo(token(stranger))).rejects.toMatchObject(failed);
    await expect(apple.getUserInfo(token(a, {}, { alg: 'none' }))).rejects.toMatchObject(failed);
    await expect(apple.getUserInfo('not-a-token')).rejects.toMatchObject(failed);
  });

  it('공개키는 한 번 받아 두고, 모르는 키가 오면 한 번만 다시 받는다', async () => {
    const b = keyPair('key-b');
    const { apple, fetchKeys } = realService([[a], [a, b]]);
    await apple.getUserInfo(token(a));
    await apple.getUserInfo(token(a));
    expect(fetchKeys).toHaveBeenCalledTimes(1);
    expect(await apple.getUserInfo(token(b))).toEqual({ appleId: '001234.abcdef.0987' });
    expect(fetchKeys).toHaveBeenCalledTimes(2);
    await expect(apple.getUserInfo(token(keyPair('key-c')))).rejects.toMatchObject(failed);
    expect(fetchKeys).toHaveBeenCalledTimes(3);
  });

  it('받을 앱(번들 ID)을 정하지 않았으면 실제 모드로 뜨지 않는다', () => {
    expect(() => realService([[a]], '')).toThrow(/APPLE_AUDIENCES/);
  });
});
