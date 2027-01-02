import { HttpStatus, Inject, Injectable, Logger, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorCode } from '@prologue/shared';
import { createHash, createPublicKey, verify, type JsonWebKey } from 'node:crypto';
import { AppException } from '../common/exceptions/app.exception';

export interface AppleUserInfo {
  /** Apple 사용자 ID(신원 토큰의 sub). User.appleId 에 저장 */
  appleId: string;
}

type AppleKey = JsonWebKey & { kid?: string };

/** 시험에서 바꿔 끼우는 바깥 의존 — 공개키 받기와 지금 시각 */
export interface AppleIdentityDeps {
  fetchKeys: () => Promise<{ keys: AppleKey[] }>;
  now: () => number;
}

/** 시험에서만 넣는다 — 앱에서는 제공하지 않아 기본값을 쓴다 */
export const APPLE_IDENTITY_DEPS = 'APPLE_IDENTITY_DEPS';

const ISSUER = 'https://appleid.apple.com';
const KEYS_URL = 'https://appleid.apple.com/auth/keys';
/** 공개키를 다시 받지 않고 쓰는 시간 */
const KEYS_TTL_MS = 60 * 60 * 1000;
/** 서버와 Apple 의 시계 차이 허용 */
const CLOCK_SKEW_S = 60;

async function fetchAppleKeys(): Promise<{ keys: AppleKey[] }> {
  const res = await fetch(KEYS_URL);
  if (!res.ok) throw new Error(`Apple 공개키 응답 ${res.status}`);
  return (await res.json()) as { keys: AppleKey[] };
}

/**
 * Apple 로그인 신원 토큰으로 Apple 사용자 ID 를 얻는다 (가입 연결 설계 6.1).
 *
 * - mock: 토큰 해시로 결정적 ID — 같은 테스트 계정은 늘 같은 사람
 * - real: Apple 공개키로 서명을 확인하고, 발급자·받는 앱(번들 ID)·만료를 본 뒤 sub 를 쓴다
 *
 * env: APPLE_IDENTITY_PROVIDER=mock|real (기본 mock)
 *      APPLE_AUDIENCES=출시용 번들 ID,개발용 번들 ID (real 일 때 필수)
 */
@Injectable()
export class AppleIdentityService {
  private readonly logger = new Logger(AppleIdentityService.name);
  private readonly mode: 'mock' | 'real';
  private readonly audiences: string[] = [];
  private readonly deps: AppleIdentityDeps;
  private keys: AppleKey[] = [];
  private keysAt = 0;

  constructor(config: ConfigService, @Optional() @Inject(APPLE_IDENTITY_DEPS) deps?: AppleIdentityDeps) {
    this.mode = config.get<string>('APPLE_IDENTITY_PROVIDER') === 'real' ? 'real' : 'mock';
    this.deps = deps ?? { fetchKeys: fetchAppleKeys, now: () => Date.now() };
    if (this.mode === 'real') {
      this.audiences = (config.get<string>('APPLE_AUDIENCES') ?? '').split(',').map(s => s.trim()).filter(Boolean);
      if (this.audiences.length === 0) throw new Error('APPLE_IDENTITY_PROVIDER=real 이면 APPLE_AUDIENCES(번들 ID)가 있어야 합니다.');
    }
  }

  async getUserInfo(identityToken: string): Promise<AppleUserInfo> {
    if (this.mode === 'mock') {
      return { appleId: createHash('sha256').update(identityToken).digest('hex').slice(0, 16) };
    }
    return { appleId: await this.verifyToken(identityToken) };
  }

  private async verifyToken(identityToken: string): Promise<string> {
    const parts = identityToken.split('.');
    if (parts.length !== 3) throw this.fail('형식');
    const [head, body, signature] = parts;
    const header = this.decode(head);
    const claims = this.decode(body);
    if (header.alg !== 'RS256' || typeof header.kid !== 'string') throw this.fail('서명 방식');

    const key = await this.findKey(header.kid);
    if (!key) throw this.fail('모르는 키');
    const ok = verify('RSA-SHA256', Buffer.from(`${head}.${body}`), createPublicKey({ key, format: 'jwk' }), Buffer.from(signature, 'base64url'));
    if (!ok) throw this.fail('서명');

    const now = this.deps.now() / 1000;
    const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
    if (claims.iss !== ISSUER) throw this.fail('발급자');
    if (!aud.some(a => typeof a === 'string' && this.audiences.includes(a))) throw this.fail('받는 앱');
    if (typeof claims.exp !== 'number' || claims.exp + CLOCK_SKEW_S < now) throw this.fail('만료');
    if (typeof claims.sub !== 'string' || claims.sub.length === 0) throw this.fail('사용자 ID');
    return claims.sub;
  }

  /** 받아 둔 키에서 찾고, 없거나 오래됐으면 한 번만 다시 받는다 (Apple 은 키를 바꿔 가며 쓴다) */
  private async findKey(kid: string): Promise<AppleKey | undefined> {
    const fresh = this.deps.now() - this.keysAt < KEYS_TTL_MS;
    const cached = fresh ? this.keys.find(k => k.kid === kid) : undefined;
    if (cached) return cached;
    try {
      this.keys = (await this.deps.fetchKeys()).keys ?? [];
      this.keysAt = this.deps.now();
    } catch (err) {
      this.logger.warn(`Apple 공개키를 받지 못함: ${(err as Error).message}`);
      throw new AppException(ErrorCode.APPLE_AUTH_FAILED, 'Apple 로그인을 확인하지 못했어요.', HttpStatus.BAD_GATEWAY);
    }
    return this.keys.find(k => k.kid === kid);
  }

  private decode(part: string): Record<string, unknown> {
    try {
      const value = JSON.parse(Buffer.from(part, 'base64url').toString('utf8'));
      if (value && typeof value === 'object') return value as Record<string, unknown>;
    } catch {
      // 아래에서 거절
    }
    throw this.fail('형식');
  }

  /** 거절 이유는 로그에만(토큰 내용은 남기지 않는다), 응답은 하나로 */
  private fail(reason: string): AppException {
    this.logger.warn(`Apple 신원 토큰 거절: ${reason}`);
    return new AppException(ErrorCode.APPLE_AUTH_FAILED, 'Apple 로그인을 확인하지 못했어요.', HttpStatus.UNAUTHORIZED);
  }
}
