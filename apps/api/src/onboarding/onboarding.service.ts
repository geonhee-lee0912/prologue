import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { Prisma, type UserStatus } from '@prisma/client';
import {
  ErrorCode,
  isBasicProfileComplete,
  MANNER_PLEDGE_COPY,
  POLICY,
  SINGLE_PLEDGE_COPY,
  type OnboardingStep,
} from '@prologue/shared';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { fromStored, type ReadFact } from '../profile/basic-profile.mapper';
import type { PledgeDto } from './dto/pledge.dto';
import type { RelationshipPreferenceDto } from './dto/relationship-preference.dto';

export interface OnboardingStatusView {
  identityVerified: boolean;
  basicProfileComplete: boolean;
  nextStep: OnboardingStep;
}

/** 가입 단계 — 본인인증 → 기본 프로필 → 완료 (가입 연결 설계 2026-12-19 6.4) */
export function computeNextStep(s: Omit<OnboardingStatusView, 'nextStep'>): OnboardingStep {
  if (!s.identityVerified) return 'identity_verification';
  if (!s.basicProfileComplete) return 'basic_profile';
  return 'completed';
}

/**
 * @fr FR-B03 나이 확인 (자동 — 본인 인증 시점 ageVerified=true)
 * @fr FR-B04 관계 목적 설문
 * @fr FR-B05 매너 서약
 * @fr FR-B06 싱글 상태 서약
 *
 * 패턴 2 (NestJS 경유 — 다단계 검증·다중 테이블 갱신).
 */
@Injectable()
export class OnboardingService {
  private readonly logger = new Logger(OnboardingService.name);

  constructor(private readonly prisma: PrismaService) {}

  /** 로그인 응답이 함께 쓰는 남은 가입 단계 */
  async nextStepFor(userId: string): Promise<OnboardingStep> {
    return (await this.read(userId)).view.nextStep;
  }

  /** 앱을 켤 때 묻는 가입 단계 — 정지·탈퇴한 계정은 남은 토큰으로 들어오지 못하고 그 사실을 듣는다 */
  async getStatus(userId: string): Promise<OnboardingStatusView> {
    const { accountStatus, view } = await this.read(userId);
    if (accountStatus === 'suspended') {
      throw new AppException(ErrorCode.ACCOUNT_SUSPENDED, '이용이 정지된 계정이에요.', HttpStatus.FORBIDDEN);
    }
    if (accountStatus === 'withdrawn') {
      throw new AppException(ErrorCode.ACCOUNT_WITHDRAWN, '탈퇴한 계정이에요.', HttpStatus.FORBIDDEN);
    }
    return view;
  }

  /**
   * 상태(status)가 아니라 데이터로 본다 — 본인이 적은 칸·사진으로 기본 프로필을 다시 만들어
   * 앱과 같은 필수 항목 검사를 돌린다. 갈피가 들은 칸은 세지 않는다.
   */
  private async read(userId: string): Promise<{ accountStatus: UserStatus; view: OnboardingStatusView }> {
    const user = await this.prisma.user.findUnique({ where: { id: userId }, include: { auth: true } });
    if (!user) {
      throw new AppException(ErrorCode.NOT_FOUND, '사용자를 찾을 수 없습니다.', HttpStatus.NOT_FOUND);
    }
    const [facts, profile, photos] = await Promise.all([
      this.prisma.profileFact.findMany({ where: { userId } }),
      this.prisma.profile.findUnique({ where: { userId } }),
      this.prisma.photo.findMany({ where: { userId, deletedAt: null }, select: { id: true } }),
    ]);
    const basic = fromStored({
      user,
      facts: facts as ReadFact[],
      // 필수 검사는 사진 수만 본다 — 서명 URL 을 만들지 않는다
      photos: photos.map((p) => ({ id: p.id, url: p.id })),
      displayName: profile?.displayName ?? null,
    });
    const view = { identityVerified: user.auth?.identityVerified ?? false, basicProfileComplete: isBasicProfileComplete(basic) };
    return { accountStatus: user.status, view: { ...view, nextStep: computeNextStep(view) } };
  }

  async saveRelationshipPreference(
    userId: string,
    dto: RelationshipPreferenceDto,
  ): Promise<{ nextStep: OnboardingStep }> {
    const { intent, pace, contactFrequency, marriageOpenness, extra } = dto;
    const mergedExtra: Prisma.InputJsonValue = {
      ...(extra ?? {}),
      ...(marriageOpenness ? { marriageOpenness } : {}),
    };
    const extraInput =
      Object.keys(mergedExtra as Record<string, unknown>).length > 0 ? mergedExtra : Prisma.DbNull;

    await this.prisma.relationshipPreference.upsert({
      where: { userId },
      create: { userId, intent, pace, contactFrequency, extra: extraInput },
      update: { intent, pace, contactFrequency, extra: extraInput },
    });

    this.logger.log(`relationship preference saved ${userId}`);
    const next = await this.getStatus(userId);
    return { nextStep: next.nextStep };
  }

  async agreeMannerPledge(
    userId: string,
    dto: PledgeDto,
  ): Promise<{ nextStep: OnboardingStep }> {
    this.assertAgreed(dto);
    this.assertVersion(dto.version, MANNER_PLEDGE_COPY.version);

    await this.prisma.userAuth.update({
      where: { userId },
      data: {
        mannerPledgeAgreed: true,
        mannerPledgeAgreedAt: new Date(),
      },
    });

    this.logger.log(`manner pledge agreed ${userId}`);
    const next = await this.getStatus(userId);
    return { nextStep: next.nextStep };
  }

  async agreeSinglePledge(
    userId: string,
    dto: PledgeDto,
  ): Promise<{ nextStep: OnboardingStep }> {
    this.assertAgreed(dto);
    this.assertVersion(dto.version, SINGLE_PLEDGE_COPY.version);

    await this.prisma.userAuth.update({
      where: { userId },
      data: {
        singlePledgeAgreed: true,
        singlePledgeAgreedAt: new Date(),
      },
    });

    this.logger.log(`single pledge agreed ${userId}`);
    const next = await this.getStatus(userId);
    return { nextStep: next.nextStep };
  }

  private assertAgreed(dto: PledgeDto): void {
    if (!dto.agreed) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        '서약에 동의해야 진행할 수 있어요.',
        HttpStatus.BAD_REQUEST,
      );
    }
  }

  private assertVersion(provided: string | undefined, current: string): void {
    if (provided !== undefined && provided !== current) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        '서약 문구가 갱신되었어요. 다시 확인해주세요.',
        HttpStatus.BAD_REQUEST,
      );
    }
  }
}
