import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ErrorCode } from '@prologue/shared';
import { createHash } from 'node:crypto';
import { AppException } from '../common/exceptions/app.exception';

export interface AppleUserInfo {
  /** Apple 사용자 ID. User.appleId 에 저장 */
  appleId: string;
}

/**
 * Apple 로그인 신원 토큰으로 Apple 사용자 ID 를 얻는다 (가입 연결 설계 6.1).
 *
 * - mock: 토큰 해시로 결정적 ID — 같은 테스트 계정은 늘 같은 사람
 * - real: Apple 공개키로 신원 토큰 검증 — Apple 개발자 계정 설정 뒤 구현
 *
 * env: APPLE_IDENTITY_PROVIDER=mock|real (기본 mock)
 */
@Injectable()
export class AppleIdentityService {
  private readonly logger = new Logger(AppleIdentityService.name);
  private readonly mode: 'mock' | 'real';

  constructor(config: ConfigService) {
    this.mode = config.get<string>('APPLE_IDENTITY_PROVIDER') === 'real' ? 'real' : 'mock';
  }

  async getUserInfo(identityToken: string): Promise<AppleUserInfo> {
    if (this.mode === 'real') {
      throw new AppException(ErrorCode.INTERNAL_ERROR, 'Apple 로그인은 아직 준비 중입니다.', HttpStatus.NOT_IMPLEMENTED);
    }
    return { appleId: createHash('sha256').update(identityToken).digest('hex').slice(0, 16) };
  }
}
