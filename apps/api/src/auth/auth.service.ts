import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ErrorCode,
  IDENTITY_VERIFICATION_PROVIDER,
  isBirthDate,
  isSignupConsentType,
  manAge,
  POLICY,
  SIGNUP_REQUIRED_CONSENTS,
  type OnboardingStep,
  SMS_PROVIDER,
  type IdentityVerificationProvider,
  type IdentityVerificationStartResult,
  type SmsProvider,
  toSuspensionReason,
} from '@prologue/shared';
import type { User } from '@prisma/client';
import { createHash, randomInt, randomUUID } from 'node:crypto';
import { AppException } from '../common/exceptions/app.exception';
import { OnboardingService } from '../onboarding/onboarding.service';
import { PrismaService } from '../prisma/prisma.service';
import { carryOver, rejoinVerdict } from '../users/rejoin';
import { AppleIdentityService } from './apple-identity.service';
import type { CompleteIdentityDto, ConsentItemDto } from './dto/complete-identity.dto';
import type { LoginAppleDto } from './dto/login-apple.dto';
import type { LoginKakaoDto } from './dto/login-kakao.dto';
import type { SendOtpDto } from './dto/send-otp.dto';
import type { StartIdentityDto } from './dto/start-identity.dto';
import type { VerifyOtpDto } from './dto/verify-otp.dto';
import { JwtIssuerService } from './jwt-issuer.service';
import { KakaoUserInfoService } from './kakao-user-info.service';
import { OtpStoreService } from './otp-store.service';
import { hashPhone } from './phone-hash.util';
import { SessionStoreService } from './session-store.service';

export interface AuthResponse {
  accessToken: string;
  refreshToken: string;
  isNewUser: boolean;
  identityVerified: boolean;
  /** 남은 가입 단계 — 모든 로그인 응답이 같은 계산을 쓴다 (가입 연결 설계 6.4) */
  nextStep: OnboardingStep;
}

/**
 * FR-A01 회원가입 (본인 인증) + FR-A02 로그인 (CI 기반 자동 분기).
 * FR-B01 본인 인증은 가입 트랜잭션과 동일 시점에 완료된다.
 */
@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(IDENTITY_VERIFICATION_PROVIDER)
    private readonly identity: IdentityVerificationProvider,
    @Inject(SMS_PROVIDER)
    private readonly sms: SmsProvider,
    private readonly sessionStore: SessionStoreService,
    private readonly otpStore: OtpStoreService,
    private readonly prisma: PrismaService,
    private readonly jwtIssuer: JwtIssuerService,
    private readonly kakao: KakaoUserInfoService,
    private readonly config: ConfigService,
    private readonly apple: AppleIdentityService,
    private readonly onboarding: OnboardingService,
  ) {}

  // ============================================================
  // 로그인 (FR-A02) — SMS OTP
  // ============================================================

  /**
   * 가입된 휴대폰 번호로 OTP 발송. 미가입자 노출 방지를 위해
   * 응답은 항상 동일 형태 (성공/미가입 구분 안 함).
   */
  async sendLoginOtp(dto: SendOtpDto): Promise<{ sentAt: string }> {
    const pepper = this.requirePepper();
    const phoneHash = hashPhone(dto.phoneNumber, pepper);

    const user = await this.prisma.user.findUnique({ where: { phoneHash } });
    if (user) {
      // 6자리 코드 (010000~999999)
      const code = String(randomInt(0, 1_000_000)).padStart(6, '0');
      await this.otpStore.issue(phoneHash, code);
      await this.sms.sendOtp(dto.phoneNumber, code);
    } else {
      // 미가입자 — 응답은 동일하게 보내되 실제 SMS 발송 안 함.
      // (사용자 열거 공격 방지)
      this.logger.warn(`OTP requested for unregistered phone`);
    }

    return { sentAt: new Date().toISOString() };
  }

  async verifyLoginOtp(dto: VerifyOtpDto): Promise<AuthResponse> {
    const pepper = this.requirePepper();
    const phoneHash = hashPhone(dto.phoneNumber, pepper);

    const result = await this.otpStore.verify(phoneHash, dto.code);
    if (result === 'expired') {
      throw new AppException(ErrorCode.OTP_EXPIRED, '인증 코드가 만료되었습니다.', HttpStatus.UNAUTHORIZED);
    }
    if (result === 'too_many_attempts') {
      throw new AppException(
        ErrorCode.OTP_TOO_MANY_ATTEMPTS,
        '인증 시도 횟수를 초과했습니다. 잠시 후 다시 시도해 주세요.',
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
    if (result === 'invalid') {
      throw new AppException(ErrorCode.OTP_INVALID, '인증 코드가 올바르지 않습니다.', HttpStatus.UNAUTHORIZED);
    }

    const user = await this.prisma.user.findUnique({ where: { phoneHash } });
    if (!user) {
      // OTP 검증 통과했는데 user 없음 — 이론상 불가능 (sendLoginOtp 가 user 있을 때만 발급)
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        '등록되지 않은 휴대폰입니다.',
        HttpStatus.UNAUTHORIZED,
      );
    }
    this.checkAccountStatus(user);

    const accessToken = this.jwtIssuer.issueAccessToken({ sub: user.id });
    const refreshToken = await this.jwtIssuer.issueRefreshToken(user.id);

    return {
      accessToken,
      refreshToken,
      isNewUser: false,
      identityVerified: true,
      nextStep: await this.onboarding.nextStepFor(user.id),
    };
  }

  private requirePepper(): string {
    const pepper = this.config.get<string>('PHONE_HASH_PEPPER');
    if (!pepper) {
      throw new Error('PHONE_HASH_PEPPER 환경변수가 설정되지 않았습니다.');
    }
    return pepper;
  }

  // ============================================================
  // Refresh / Logout
  // ============================================================

  async refresh(refreshToken: string): Promise<{ accessToken: string; refreshToken: string }> {
    const tokenHash = this.jwtIssuer.hashRefreshToken(refreshToken);
    const stored = await this.prisma.refreshToken.findUnique({
      where: { tokenHash },
      include: { user: true },
    });

    if (!stored) {
      throw new AppException(ErrorCode.UNAUTHORIZED, '유효하지 않은 토큰입니다.', HttpStatus.UNAUTHORIZED);
    }
    if (stored.revokedAt) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        '이미 사용된 토큰입니다. 다시 로그인해 주세요.',
        HttpStatus.UNAUTHORIZED,
      );
    }
    if (stored.expiresAt < new Date()) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        '토큰이 만료되었습니다. 다시 로그인해 주세요.',
        HttpStatus.UNAUTHORIZED,
      );
    }
    this.checkAccountStatus(stored.user);

    const newRefreshToken = await this.jwtIssuer.rotateRefreshToken(stored.id, stored.userId);
    const newAccessToken = this.jwtIssuer.issueAccessToken({ sub: stored.userId });

    return { accessToken: newAccessToken, refreshToken: newRefreshToken };
  }

  // ============================================================
  // 카카오 로그인 (FR-A02)
  // ============================================================

  async loginKakao(dto: LoginKakaoDto): Promise<AuthResponse> {
    const info = await this.kakao.getUserInfo(dto.kakaoAccessToken);
    const user = await this.prisma.user.findUnique({ where: { kakaoId: info.kakaoId } });
    if (!user) {
      throw new AppException(
        ErrorCode.KAKAO_NOT_REGISTERED,
        '카카오로 가입한 적이 없는 계정입니다. 가입을 먼저 진행해 주세요.',
        HttpStatus.UNAUTHORIZED,
      );
    }
    this.checkAccountStatus(user);

    const accessToken = this.jwtIssuer.issueAccessToken({ sub: user.id });
    const refreshToken = await this.jwtIssuer.issueRefreshToken(user.id);

    return {
      accessToken,
      refreshToken,
      isNewUser: false,
      identityVerified: true,
      nextStep: await this.onboarding.nextStepFor(user.id),
    };
  }

  /** Apple 로그인 — 가입한 적 없는 Apple 계정이면 가입으로 안내한다 */
  async loginApple(dto: LoginAppleDto): Promise<AuthResponse> {
    const info = await this.apple.getUserInfo(dto.appleIdentityToken);
    const user = await this.prisma.user.findUnique({ where: { appleId: info.appleId } });
    if (!user) {
      throw new AppException(
        ErrorCode.APPLE_NOT_REGISTERED,
        'Apple 로 가입한 적이 없는 계정입니다. 가입을 먼저 진행해 주세요.',
        HttpStatus.UNAUTHORIZED,
      );
    }
    this.checkAccountStatus(user);
    return this.issueFor(user.id, false);
  }

  private async issueFor(userId: string, isNewUser: boolean): Promise<AuthResponse> {
    const accessToken = this.jwtIssuer.issueAccessToken({ sub: userId });
    const refreshToken = await this.jwtIssuer.issueRefreshToken(userId);
    return { accessToken, refreshToken, isNewUser, identityVerified: true, nextStep: await this.onboarding.nextStepFor(userId) };
  }

  /**
   * 로그아웃: 해당 사용자의 모든 활성 refresh token 을 revoke 하고 푸시 토큰을 지운다.
   * 푸시 토큰을 남기면 앱이 지우기를 빠뜨렸을 때 로그아웃한(또는 넘겨준) 기기 잠금화면에 갈피의 말이 계속 뜬다.
   * (단일 디바이스만 로그아웃하려면 특정 refresh token 만 revoke 하도록 확장 가능)
   */
  async logout(userId: string): Promise<{ revokedCount: number }> {
    const result = await this.prisma.refreshToken.updateMany({
      where: { userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    await this.prisma.pushToken.deleteMany({ where: { userId } });
    return { revokedCount: result.count };
  }

  async startIdentity(dto?: StartIdentityDto): Promise<IdentityVerificationStartResult> {
    const provider = dto?.provider ?? (dto?.kakaoAccessToken ? 'kakao' : undefined);
    const token = dto?.token ?? dto?.kakaoAccessToken;
    if (provider && !token) {
      throw new AppException(ErrorCode.VALIDATION_ERROR, '계정 토큰이 없습니다.', HttpStatus.BAD_REQUEST);
    }
    let account: { kakaoId?: string; appleId?: string } = {};

    if (provider === 'kakao') {
      const info = await this.kakao.getUserInfo(token!);
      // 이미 카카오로 가입한 사용자는 로그인 경로 안내
      const exists = await this.prisma.user.findUnique({ where: { kakaoId: info.kakaoId } });
      if (exists) {
        throw new AppException(
          ErrorCode.KAKAO_ALREADY_REGISTERED,
          '이미 가입된 카카오 계정입니다. 로그인을 이용해 주세요.',
          HttpStatus.CONFLICT,
        );
      }
      account = { kakaoId: info.kakaoId };
    } else if (provider === 'apple') {
      const info = await this.apple.getUserInfo(token!);
      const exists = await this.prisma.user.findUnique({ where: { appleId: info.appleId } });
      if (exists) {
        throw new AppException(
          ErrorCode.APPLE_ALREADY_REGISTERED,
          '이미 가입된 Apple 계정입니다. 로그인을 이용해 주세요.',
          HttpStatus.CONFLICT,
        );
      }
      account = { appleId: info.appleId };
    }

    const result = await this.identity.startVerification();
    this.sessionStore.start(result.sessionId, account);
    // 세션 ID 는 끝난 뒤 다시 묻기에 쓰이므로 로그에 통째로 남기지 않는다
    this.logger.log(`identity session started: ${result.sessionId.slice(0, 8)}… (${provider ?? 'phone'})`);
    return result;
  }

  async completeIdentity(dto: CompleteIdentityDto): Promise<AuthResponse> {
    const session = this.sessionStore.get(dto.sessionId);
    if (!session) {
      throw new AppException(
        ErrorCode.OTP_INVALID,
        '본인 인증 세션이 만료되었거나 유효하지 않습니다. 다시 시작해 주세요.',
        HttpStatus.UNAUTHORIZED,
      );
    }
    // 앞서 끝난 요청의 응답을 앱이 못 받은 경우 — 본인인증 업체를 다시 부르지 않고 같은 계정을 돌려준다
    const callbackHash = createHash('sha256').update(dto.callbackToken).digest('hex');
    if (session.completed) {
      // 세션 ID 만으로는 토큰을 주지 않는다 — 같은 인증 결과를 들고 온 재요청만
      if (session.completed.callbackHash !== callbackHash) {
        throw new AppException(
          ErrorCode.OTP_INVALID,
          '본인 인증 세션이 만료되었거나 유효하지 않습니다. 다시 시작해 주세요.',
          HttpStatus.UNAUTHORIZED,
        );
      }
      const user = await this.prisma.user.findUnique({ where: { id: session.completed.userId } });
      if (!user) {
        throw new AppException(ErrorCode.UNAUTHORIZED, '계정을 찾을 수 없습니다.', HttpStatus.UNAUTHORIZED);
      }
      this.checkAccountStatus(user);
      return this.issueFor(session.completed.userId, session.completed.isNewUser);
    }

    const result = await this.identity.completeVerification(dto.sessionId, dto.callbackToken);

    // 동일 CI 로 가입한 기존 사용자 조회
    const existing = await this.prisma.userAuth.findUnique({
      where: { identityCiHash: result.ciHash },
      include: { user: true },
    });

    let user;
    let isNewUser = false;

    // 탈퇴한 계정이면 새로 가입한다 — 정지된 사람은 막고, 처리 중인 신고가 있으면 미룬다 (운영자 2026-12-25)
    const left = existing?.user.status === 'withdrawn' ? existing.user : null;
    if (!existing || left) {
      const verdict = await rejoinVerdict(this.prisma, result.ciHash, left?.id ?? null, new Date());
      if (verdict === 'blocked') this.refuseSuspended(left);
      if (verdict === 'held') {
        throw new AppException(ErrorCode.REJOIN_ON_HOLD, '지금은 다시 가입할 수 없어요. 확인이 끝나면 가입할 수 있어요.', HttpStatus.FORBIDDEN);
      }
    }

    if (existing && !left) {
      user = existing.user;
      this.checkAccountStatus(user);
      // 같은 사람이 다른 계정으로 왔다 — 막고 가입한 쪽을 알려 준다 (운영자 2026-12-27). 본인인증을 마친 본인에게만 알린다
      const joinedWith = user.kakaoId ?? user.appleId;
      const cameWith = session.kakaoId ?? session.appleId;
      if (joinedWith && cameWith && joinedWith !== cameWith) {
        throw new AppException(ErrorCode.ALREADY_JOINED, '이미 가입한 계정이 있어요.', HttpStatus.CONFLICT, {
          provider: user.kakaoId ? 'kakao' : 'apple',
        });
      }
    } else {
      // 신규 사용자: 가입 흐름
      this.requireConsents(dto.consents);
      this.requireMinimumAge(result.birthDate);

      const pepper = this.requirePepper();
      const phoneHash = hashPhone(result.phoneNumber, pepper);

      // 휴대폰 중복 가입 방지 (CI 와 phoneHash 둘 다 unique)
      const existingByPhone = await this.prisma.user.findUnique({ where: { phoneHash } });
      if (existingByPhone) {
        throw new AppException(
          ErrorCode.PHONE_ALREADY_REGISTERED,
          '이미 등록된 휴대폰 번호입니다.',
          HttpStatus.CONFLICT,
        );
      }

      const userId = randomUUID();
      const consents = dto.consents ?? [];
      user = await this.prisma.$transaction(async (tx) => {
        // 본인인증 해시는 한 계정에만 — 새 계정이 이어받는다
        if (left) await tx.userAuth.update({ where: { userId: left.id }, data: { identityCiHash: null } });
        const newUser = await tx.user.create({
          data: {
            id: userId,
            phoneHash,
            kakaoId: session.kakaoId,
            appleId: session.appleId,
            loginProvider: session.kakaoId ? 'kakao' : session.appleId ? 'apple' : 'phone',
            gender: result.gender,
            birthYear: result.birthYear,
            // 만 나이 계산에만 쓴다. 다른 사용자에게는 나이 숫자만 보인다 (운영자 2027-01-02)
            birthDate: new Date(`${result.birthDate}T00:00:00Z`),
            // 목표 성별 / 지역은 기본 프로필 저장 때 갱신된다. 기본값 설정.
            targetGender: result.gender === 'male' ? 'female' : 'male',
            region1: '미설정',
            status: 'pending',
            rejoinedFromId: left?.id,
          },
        });
        await tx.userAuth.create({
          data: {
            userId: newUser.id,
            identityVerified: true,
            identityVerifiedAt: result.verifiedAt,
            identityCiHash: result.ciHash,
            identityProvider: 'mock',
            ageVerified: true,
          },
        });
        await tx.userConsent.createMany({
          data: consents.map((c) => ({
            userId: newUser.id,
            consentType: c.type,
            // 필수 여부는 앱이 보낸 표시가 아니라 서버 목록으로 적는다
            required: SIGNUP_REQUIRED_CONSENTS.includes(c.type as never),
            agreed: c.agreed,
            version: c.version,
          })),
        });
        if (left) await carryOver(tx, left.id, newUser.id);
        return newUser;
      });
      isNewUser = true;
      this.logger.log(`new user signed up: ${user.id}`);
    }

    this.sessionStore.complete(dto.sessionId, user.id, isNewUser, callbackHash);
    return this.issueFor(user.id, isNewUser);
  }

  private checkAccountStatus(user: Pick<User, 'id' | 'status' | 'suspensionReason'>): void {
    if (user.status === 'withdrawn') {
      throw new AppException(
        ErrorCode.ACCOUNT_WITHDRAWN,
        '탈퇴한 계정입니다.',
        HttpStatus.FORBIDDEN,
      );
    }
    if (user.status === 'suspended') this.refuseSuspended(user);
  }

  /**
   * 정지된 사람 — 사유의 큰 갈래와 문의할 때 쓸 확인표를 준다 (운영자 2026-12-27).
   * 신고가 있었는지, 누가·언제·무슨 말이었는지는 담지 않는다. 정지된 채 탈퇴한 사람은 사유를 남기지 않아 '그 밖'이 된다
   */
  private refuseSuspended(user: Pick<User, 'id' | 'suspensionReason'> | null): never {
    throw new AppException(ErrorCode.ACCOUNT_SUSPENDED, '제재 중인 계정입니다.', HttpStatus.FORBIDDEN, {
      reason: toSuspensionReason(user?.suspensionReason),
      ...(user && { inquiryPass: this.jwtIssuer.issueInquiryPass(user.id, 'account') }),
    });
  }

  /** 앱이 보낸 required 표시는 믿지 않는다 — 서버 목록의 필수 셋에 동의했는지만 본다 (가입 연결 설계 6.2) */
  private requireConsents(consents?: ConsentItemDto[]): void {
    const list = consents ?? [];
    if (list.some((c) => !isSignupConsentType(c.type))) {
      throw new AppException(ErrorCode.VALIDATION_ERROR, '가입에서 받을 수 없는 동의가 있습니다.', HttpStatus.BAD_REQUEST);
    }
    if (SIGNUP_REQUIRED_CONSENTS.some((type) => !list.some((c) => c.type === type && c.agreed))) {
      throw new AppException(
        ErrorCode.REQUIRED_CONSENT_MISSING,
        '필수 약관에 동의해 주세요.',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private requireMinimumAge(birthDate: string): void {
    // 만 나이 — 한국 날짜로 생일이 지났는지까지 본다 (운영자 2027-01-02)
    if (!isBirthDate(birthDate) || manAge(birthDate, new Date()) < POLICY.account.minAge) {
      throw new AppException(
        ErrorCode.AGE_NOT_ELIGIBLE,
        `만 ${POLICY.account.minAge}세 이상만 가입할 수 있습니다.`,
        HttpStatus.FORBIDDEN,
      );
    }
  }
}
