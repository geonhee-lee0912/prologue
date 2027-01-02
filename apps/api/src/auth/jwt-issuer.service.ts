import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { POLICY, type SignedOutInquiryKind } from '@prologue/shared';
import { createHash, createHmac, randomBytes } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';

interface AccessTokenInput {
  sub: string;
}

const ACCESS_TOKEN_TTL = '15m';
const REFRESH_TOKEN_TTL_MS = POLICY.security.refreshTokenTtlDays * 24 * 60 * 60 * 1000;

@Injectable()
export class JwtIssuerService {
  constructor(
    private readonly jwt: JwtService,
    private readonly config: ConfigService,
    private readonly prisma: PrismaService,
  ) {}

  /**
   * Supabase 호환 HS256 access token 발급.
   * SupabaseJwtStrategy 가 동일 secret 으로 검증.
   * 휴대폰/이메일은 페이로드에 절대 포함하지 않는다 (PII).
   */
  issueAccessToken(input: AccessTokenInput): string {
    const secret = this.config.get<string>('SUPABASE_JWT_SECRET');
    if (!secret) {
      throw new Error('SUPABASE_JWT_SECRET 환경변수가 설정되지 않았습니다.');
    }
    return this.jwt.sign(
      {
        sub: input.sub,
        role: 'authenticated',
        aud: 'authenticated',
        iss: 'prologue',
      },
      {
        secret,
        algorithm: 'HS256',
        expiresIn: ACCESS_TOKEN_TTL,
      },
    );
  }

  /**
   * 로그인하지 못한 사람이 문의를 보낼 때 쓰는 확인표 — 본인 계정으로 온 것을 확인한 뒤에만 준다.
   * 열쇠를 따로 뽑아 서명한다: 로그인 토큰으로도, Supabase 에서도 통하지 않는다
   */
  issueInquiryPass(userId: string, kind: SignedOutInquiryKind): string {
    return this.jwt.sign({ sub: userId, kind }, { secret: this.inquirySecret(), algorithm: 'HS256', expiresIn: POLICY.inquiry.passMinutes * 60 });
  }

  /** 확인표를 읽는다. 시간이 지났거나 우리가 준 것이 아니면 null */
  readInquiryPass(pass: string): { userId: string; kind: SignedOutInquiryKind } | null {
    const secret = this.inquirySecret();
    try {
      const { sub, kind } = this.jwt.verify<{ sub: string; kind: SignedOutInquiryKind }>(pass, { secret, algorithms: ['HS256'] });
      return kind === 'account' ? { userId: sub, kind } : null;
    } catch {
      return null;
    }
  }

  private inquirySecret(): string {
    const secret = this.config.get<string>('SUPABASE_JWT_SECRET');
    if (!secret) throw new Error('SUPABASE_JWT_SECRET 환경변수가 설정되지 않았습니다.');
    return createHmac('sha256', secret).update('inquiry-pass').digest('hex');
  }

  /**
   * Refresh token 발행: 평문은 클라이언트에만 전달, 서버는 SHA-256 만 저장.
   * 기간은 POLICY.security.refreshTokenTtlDays. 회전 시 replacedById 로 추적.
   */
  async issueRefreshToken(userId: string): Promise<string> {
    const raw = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(raw).digest('hex');
    await this.prisma.refreshToken.create({
      data: {
        userId,
        tokenHash,
        expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
      },
    });
    return raw;
  }

  /**
   * 평문 refresh token 의 hash 를 반환 (DB 조회 용).
   */
  hashRefreshToken(raw: string): string {
    return createHash('sha256').update(raw).digest('hex');
  }

  /**
   * Refresh token 회전: 기존 토큰을 revoked 처리하고 새 token 발행.
   */
  async rotateRefreshToken(oldId: string, userId: string): Promise<string> {
    const raw = randomBytes(32).toString('hex');
    const tokenHash = createHash('sha256').update(raw).digest('hex');
    await this.prisma.$transaction(async (tx) => {
      const newToken = await tx.refreshToken.create({
        data: {
          userId,
          tokenHash,
          expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
        },
      });
      await tx.refreshToken.update({
        where: { id: oldId },
        data: { revokedAt: new Date(), replacedById: newToken.id },
      });
    });
    return raw;
  }
}
