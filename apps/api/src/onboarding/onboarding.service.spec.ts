import { describe, expect, it } from 'vitest';
import { ErrorCode } from '@prologue/shared';
import type { PrismaService } from '../prisma/prisma.service';
import { computeNextStep, OnboardingService } from './onboarding.service';

type Row = Record<string, any>;

const COMPLETE_FACTS = [
  ['area', '서울 마포구'], ['height', '170'], ['activity', 'student'], ['marriage', 'never'], ['smoking', 'no'],
  ['drinking', 'sometimes'], ['relationship_pace', 'depends'], ['mbti', 'infp'], ['major', '디자인'],
].map(([key, value]) => ({ key, value, source: 'self', letterAllowed: null }));

function service(opts: { verified?: boolean; status?: string; facts?: Row[]; photos?: number } = {}) {
  const user = { id: 'u1', status: opts.status ?? 'pending', gender: 'female', targetGender: 'male', targetAgeMin: null, targetAgeMax: null,
    region1: '서울 마포구', meetingAreas: [], longDistance: null, auth: opts.verified === false ? null : { identityVerified: true } };
  const prisma = {
    user: { findUnique: async () => user },
    profileFact: { findMany: async () => opts.facts ?? [] },
    profile: { findUnique: async () => null },
    photo: { findMany: async () => Array.from({ length: opts.photos ?? 0 }, (_, i) => ({ id: `p${i}` })) },
  };
  return new OnboardingService(prisma as unknown as PrismaService);
}

describe('가입 단계 (가입 연결 설계 6.4)', () => {
  it('순수 계산', () => {
    expect(computeNextStep({ identityVerified: false, basicProfileComplete: true })).toBe('identity_verification');
    expect(computeNextStep({ identityVerified: true, basicProfileComplete: false })).toBe('basic_profile');
    expect(computeNextStep({ identityVerified: true, basicProfileComplete: true })).toBe('completed');
  });

  it('인증 전이면 identity_verification', async () => {
    expect(await service({ verified: false, facts: COMPLETE_FACTS, photos: 1 }).nextStepFor('u1')).toBe('identity_verification');
  });

  it('인증 뒤 필수 항목이 비면 basic_profile', async () => {
    expect(await service({ facts: COMPLETE_FACTS, photos: 0 }).getStatus('u1'))
      .toEqual({ identityVerified: true, basicProfileComplete: false, nextStep: 'basic_profile' });
  });

  it('다 차면 completed', async () => {
    expect(await service({ facts: COMPLETE_FACTS, photos: 1 }).nextStepFor('u1')).toBe('completed');
  });

  it('active 여도 필수 항목이 없으면 basic_profile — 상태가 아니라 데이터로 본다', async () => {
    expect(await service({ status: 'active', facts: [], photos: 1 }).nextStepFor('u1')).toBe('basic_profile');
  });

  it('정지·탈퇴한 계정에는 가입 상태 대신 그 사실을 알린다 — 남은 토큰으로 앱에 들어가지 못한다', async () => {
    const done = { facts: COMPLETE_FACTS, photos: 1 };
    await expect(service({ ...done, status: 'suspended' }).getStatus('u1')).rejects.toMatchObject({ code: ErrorCode.ACCOUNT_SUSPENDED });
    await expect(service({ ...done, status: 'withdrawn' }).getStatus('u1')).rejects.toMatchObject({ code: ErrorCode.ACCOUNT_WITHDRAWN });
  });

  it('갈피가 들은 칸만으로는 채워지지 않는다', async () => {
    const galpi = COMPLETE_FACTS.map((f) => ({ ...f, source: 'galpi' }));
    expect(await service({ facts: galpi, photos: 1 }).nextStepFor('u1')).toBe('basic_profile');
  });
});
