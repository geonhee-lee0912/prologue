import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import {
  CONSENT_TYPES, CONSENT_VERSION, emptyProfile, ErrorCode, profileIssues, validAgeRange,
  type OnboardingStep, type ProfileItemKey, type SignupProfile,
} from '@prologue/shared';
import { AppException } from '../common/exceptions/app.exception';
import { OnboardingService } from '../onboarding/onboarding.service';
import { PhotosService } from '../photos/photos.service';
import { PrismaService } from '../prisma/prisma.service';
import { profileShapeIssue } from './profile-shape';
import { FORM_FACT_KEYS, fromStored, toCriteria, toStored, type ReadFact } from './basic-profile.mapper';
import { selfWrite, type FactRow } from './fact-rules';
import { ageOf } from '../users/age';

/** identity — 본인인증에서 받은 성별과 만 나이. 새 기기에서 내 나이·성별을 되살린다(생년월일은 보내지 않는다) */
export type BasicProfileView = SignupProfile & {
  photoIds: string[];
  identity: { gender: 'male' | 'female' | null; age: number | null };
};
export interface SaveBasicProfileInput {
  profile: Omit<SignupProfile, 'photos'>;
  photoIds: string[];
  religionConsent: boolean;
  politicalViewConsent: boolean;
}
export type CriteriaInput = Pick<SignupProfile, 'targetGender' | 'anyAge' | 'minAge' | 'maxAge' | 'meetingAreas' | 'longDistance'>;

/** 민감 칸 → 그 항목의 동의 종류 (가입 연결 설계 5.2 규칙 5) */
const SENSITIVE: Record<'religion' | 'political_view', string> = {
  religion: CONSENT_TYPES.PROFILE_RELIGION,
  political_view: CONSENT_TYPES.PROFILE_POLITICAL_VIEW,
};

/**
 * 기본 프로필 — 기준 칸(users)·사실 칸(profile_facts)·소개용 이름(profiles)·사진 순서를 한 번에 저장하고 읽는다
 * (가입 연결 설계 2026-12-19 5장·6.4). 필수 항목이 다 차면 가입이 끝난다(status active).
 */
@Injectable()
export class BasicProfileService {
  private readonly logger = new Logger(BasicProfileService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly photos: PhotosService,
    private readonly onboarding: OnboardingService,
  ) {}

  async get(userId: string): Promise<BasicProfileView> {
    const user = await this.requireUser(userId);
    const [facts, profile, photos] = await Promise.all([
      this.prisma.profileFact.findMany({ where: { userId } }),
      this.prisma.profile.findUnique({ where: { userId } }),
      this.photos.listMyPhotos(userId),
    ]);
    const stored = fromStored({
      user,
      facts: facts as ReadFact[],
      photos: photos.filter((p) => p.signedUrl).map((p) => ({ id: p.id, url: p.signedUrl! })),
      displayName: profile?.displayName ?? null,
    });
    const gender = user.gender === 'male' || user.gender === 'female' ? user.gender : null;
    return { ...stored, identity: { gender, age: user.birthYear ? ageOf({ birthYear: user.birthYear, birthDate: user.birthDate ?? null }) : null } };
  }

  async save(userId: string, raw: SaveBasicProfileInput): Promise<BasicProfileView & { nextStep: OnboardingStep }> {
    const shapeIssue = profileShapeIssue((raw.profile ?? {}) as Record<string, unknown>);
    if (shapeIssue) {
      throw new AppException(ErrorCode.VALIDATION_ERROR, '기본 프로필의 형식이 올바르지 않습니다.', HttpStatus.BAD_REQUEST, { field: shapeIssue });
    }
    // 앱이 빠뜨린 칸은 빈 값으로
    const input = { ...raw, profile: { ...emptyProfile, ...raw.profile, details: raw.profile?.details ?? {} } };
    const issues = profileIssues({ ...input.profile, photos: input.photoIds } as SignupProfile);
    if (issues.length) {
      throw new AppException(ErrorCode.PROFILE_INVALID, '기본 프로필에 빠진 항목이 있어요.', HttpStatus.BAD_REQUEST, { issues });
    }
    const user = await this.requireUser(userId);
    const mine = await this.prisma.photo.findMany({ where: { userId, deletedAt: null } });
    const mineIds = new Set(mine.map((p) => p.id));
    if (new Set(input.photoIds).size !== input.photoIds.length || input.photoIds.some((id) => !mineIds.has(id))) {
      throw new AppException(ErrorCode.VALIDATION_ERROR, '사진 목록이 올바르지 않습니다.', HttpStatus.BAD_REQUEST);
    }
    // 사진 API 의 대표 지정과 같은 규칙 — 반려된 사진은 대표가 될 수 없다
    if (mine.find((p) => p.id === input.photoIds[0])?.reviewStatus === 'rejected') {
      throw new AppException(ErrorCode.VALIDATION_ERROR, '반려된 사진은 대표 사진으로 지정할 수 없습니다.', HttpStatus.BAD_REQUEST);
    }
    const removedKeys = mine.filter((p) => !input.photoIds.includes(p.id)).map((p) => p.storageKey);

    const stored = toStored(input.profile as SignupProfile, user.gender);
    const values = new Map(stored.facts.map((f) => [f.key, f]));
    const existing = new Map((await this.prisma.profileFact.findMany({ where: { userId } })).map((f) => [f.key, f]));
    const consentNow = await this.sensitiveConsents(userId);
    const consentWanted = { religion: input.religionConsent, political_view: input.politicalViewConsent };

    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: userId },
        data: { ...stored.criteria, ...(user.status === 'pending' ? { status: 'active' } : {}) },
      });

      const changed = (Object.keys(SENSITIVE) as (keyof typeof SENSITIVE)[]).filter((k) => consentWanted[k] !== consentNow[k]);
      if (changed.length) {
        await tx.userConsent.createMany({
          data: changed.map((k) => ({ userId, consentType: SENSITIVE[k], required: false, agreed: consentWanted[k], version: CONSENT_VERSION })),
        });
      }

      for (const key of FORM_FACT_KEYS) {
        const sensitive = key in SENSITIVE ? (key as keyof typeof SENSITIVE) : null;
        if (sensitive && !consentWanted[sensitive]) {
          // 동의가 없으면 그 칸을 두지 않는다 — 누가 썼든 지운다
          if (existing.has(key)) await tx.profileFact.deleteMany({ where: { userId, key } });
          continue;
        }
        const fact = values.get(key as ProfileItemKey);
        const action = selfWrite((existing.get(key) as FactRow | undefined) ?? null, fact?.value ?? null);
        if (action === 'keep') continue;
        if (action === 'delete') {
          await tx.profileFact.deleteMany({ where: { userId, key, source: 'self' } });
          continue;
        }
        const data = { ...action, letterAllowed: fact!.letterAllowed };
        await tx.profileFact.upsert({ where: { userId_key: { userId, key } }, create: { userId, key, ...data }, update: data });
      }

      await tx.profile.upsert({
        where: { userId },
        create: { userId, displayName: stored.displayName, lifestyleTags: [] },
        update: { displayName: stored.displayName },
      });

      for (const [index, id] of input.photoIds.entries()) {
        await tx.photo.update({ where: { id }, data: { sortOrder: index, isMain: index === 0 } });
      }
      await tx.photo.updateMany({
        where: { userId, deletedAt: null, id: { notIn: input.photoIds } },
        data: { deletedAt: new Date(), isMain: false },
      });
    });
    // 빠진 사진은 저장소에서도 지운다 — 저장이 끝난 뒤에만(실패하면 사진이 그대로 남아야 한다)
    if (removedKeys.length) await this.photos.removeStored(removedKeys);
    this.logger.log(`basic profile saved: ${userId}`);

    return { ...(await this.get(userId)), nextStep: await this.onboarding.nextStepFor(userId) };
  }

  /** 소개 기준만 — 갈피 대화방·설정 화면에서 바꾼다. 사실 칸과 가입 상태는 건드리지 않는다 */
  async saveCriteria(userId: string, input: CriteriaInput): Promise<{ saved: true }> {
    if (!validAgeRange(input)) {
      throw new AppException(ErrorCode.PROFILE_INVALID, '상대 연령 범위를 확인해 주세요.', HttpStatus.BAD_REQUEST, { issues: ['상대 연령 범위'] });
    }
    const user = await this.requireUser(userId);
    const { region1: _area, ...criteria } = toCriteria({ ...input, area: user.region1 }, user.gender);
    await this.prisma.user.update({ where: { id: userId }, data: criteria });
    return { saved: true };
  }

  private async requireUser(userId: string) {
    const user = await this.prisma.user.findUnique({ where: { id: userId } });
    if (!user) throw new AppException(ErrorCode.NOT_FOUND, '사용자를 찾을 수 없습니다.', HttpStatus.NOT_FOUND);
    return user;
  }

  /** 항목 동의의 지금 상태 — 가장 마지막 행 */
  private async sensitiveConsents(userId: string): Promise<Record<keyof typeof SENSITIVE, boolean>> {
    const rows = await this.prisma.userConsent.findMany({
      where: { userId, consentType: { in: Object.values(SENSITIVE) } },
      orderBy: { agreedAt: 'asc' },
    });
    const last = (type: string) => rows.filter((r) => r.consentType === type).at(-1)?.agreed ?? false;
    return { religion: last(SENSITIVE.religion), political_view: last(SENSITIVE.political_view) };
  }
}
