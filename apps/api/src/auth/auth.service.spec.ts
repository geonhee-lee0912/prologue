import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import { SessionStoreService } from './session-store.service';

const EARLIER = new Date('2026-10-01T00:00:00Z');

/** logout 이 쓰는 두 테이블만 흉내 낸다 — 다른 사람의 행도 함께 둔다 */
function fakePrisma() {
  const db = {
    refreshTokens: [
      { id: 'r1', userId: 'u1', revokedAt: null as Date | null },
      { id: 'r2', userId: 'u1', revokedAt: EARLIER as Date | null },
      { id: 'r3', userId: 'u2', revokedAt: null as Date | null },
    ],
    pushTokens: [
      { userId: 'u1', token: 'ExponentPushToken[u1]' },
      { userId: 'u2', token: 'ExponentPushToken[u2]' },
    ],
  };
  const prisma = {
    refreshToken: {
      updateMany: async (args: { where: { userId: string; revokedAt: null }; data: { revokedAt: Date } }) => {
        const rows = db.refreshTokens.filter((t) => t.userId === args.where.userId && t.revokedAt === args.where.revokedAt);
        for (const row of rows) row.revokedAt = args.data.revokedAt;
        return { count: rows.length };
      },
    },
    pushToken: {
      deleteMany: async (args: { where: { userId: string } }) => {
        const before = db.pushTokens.length;
        db.pushTokens = db.pushTokens.filter((t) => t.userId !== args.where.userId);
        return { count: before - db.pushTokens.length };
      },
    },
  };
  return { db, prisma: prisma as unknown as PrismaService };
}

/** 로그아웃은 DB 만 쓴다 — 나머지 의존성은 비워 둔다 (vitest 는 데코레이터 메타데이터가 없어 Nest DI 없이 직접 만든다) */
const authService = (prisma: PrismaService) =>
  new AuthService({} as never, {} as never, {} as never, {} as never, prisma, {} as never, {} as never, {} as never, {} as never, {} as never);

describe('로그아웃', () => {
  it('그 사람의 살아 있는 refresh token 을 모두 거두고 푸시 토큰도 지운다 — 로그아웃한 기기 잠금화면에 갈피 말이 뜨지 않게', async () => {
    const { db, prisma } = fakePrisma();
    expect(await authService(prisma).logout('u1')).toEqual({ revokedCount: 1 });

    expect(db.refreshTokens.find((t) => t.id === 'r1')?.revokedAt).toBeInstanceOf(Date);
    // 이미 거둔 토큰의 시각은 그대로다
    expect(db.refreshTokens.find((t) => t.id === 'r2')?.revokedAt).toBe(EARLIER);
    expect(db.pushTokens.map((t) => t.userId)).toEqual(['u2']);
    // 다른 사람의 것은 건드리지 않는다
    expect(db.refreshTokens.find((t) => t.id === 'r3')?.revokedAt).toBeNull();
  });

  it('푸시 토큰이 없어도 로그아웃된다', async () => {
    const { db, prisma } = fakePrisma();
    db.pushTokens = [];
    expect(await authService(prisma).logout('u1')).toEqual({ revokedCount: 1 });
  });
});

// ============================================================
// 가입 — 동의·재요청·같은 사람·Apple (가입 연결 설계 2026-12-19 6장)
// ============================================================

type Row = Record<string, any>;

/** 가입이 쓰는 표만 흉내 낸다 */
function signupDb() {
  const db = { users: [] as Row[], auths: [] as Row[], consents: [] as Row[], refreshTokens: [] as Row[] };
  const byWhere = (where: Row) => db.users.find((u) => Object.entries(where).every(([k, v]) => u[k] === v)) ?? null;
  const prisma: Row = {
    user: {
      findUnique: async ({ where }: Row) => byWhere(where),
      create: async ({ data }: Row) => {
        const row = { kakaoId: null, appleId: null, ...Object.fromEntries(Object.entries(data).filter(([, v]) => v !== undefined)) };
        db.users.push(row);
        return row;
      },
      update: async ({ where, data }: Row) => Object.assign(byWhere(where)!, data),
    },
    userAuth: {
      findUnique: async ({ where }: Row) => {
        const auth = db.auths.find((a) => a.identityCiHash === where.identityCiHash);
        return auth ? { ...auth, user: db.users.find((u) => u.id === auth.userId) } : null;
      },
      create: async ({ data }: Row) => { db.auths.push(data); return data; },
    },
    rejoinBlock: { findUnique: async () => null },
    userConsent: { createMany: async ({ data }: Row) => { db.consents.push(...data); return { count: data.length }; } },
  };
  prisma.$transaction = async (fn: (tx: Row) => Promise<unknown>) => fn(prisma);
  return { db, prisma: prisma as unknown as PrismaService };
}

const YEAR = new Date().getFullYear();

function signupService(prisma: PrismaService, person: Row = {}) {
  let n = 0;
  const identity = {
    startVerification: async () => ({ sessionId: `s${++n}`, redirectUrl: 'mock' }),
    completeVerification: vi.fn(async () => ({
      ciHash: 'ci-1', phoneNumber: '01000000001', birthYear: YEAR - 30, birthDate: `${YEAR - 30}-06-15`, gender: 'female', verifiedAt: new Date(), ...person,
    })),
  };
  const jwt = { issueAccessToken: ({ sub }: { sub: string }) => `access:${sub}`, issueRefreshToken: async () => 'refresh', issueInquiryPass: (userId: string, kind: string) => `${kind}:${userId}` };
  const kakao = { getUserInfo: async (token: string) => ({ kakaoId: `k-${token}` }) };
  const config = { get: (key: string) => (key === 'PHONE_HASH_PEPPER' ? 'test-pepper-0123456789abcdef0123456789' : undefined) };
  const apple = { getUserInfo: async (token: string) => ({ appleId: `a-${token}` }) };
  const onboarding = { nextStepFor: async () => 'basic_profile' as const };
  const service = new AuthService(identity as never, {} as never, new SessionStoreService(), {} as never, prisma,
    jwt as never, kakao as never, config as never, apple as never, onboarding as never);
  return { service, identity };
}

const consent = (type: string, agreed = true, required = true) => ({ type, agreed, required, version: '2026-12-draft' });
const allConsents = [consent('terms_of_service'), consent('privacy_policy'), consent('sensitive_info'), consent('marketing', false, false)];

describe('가입 — 동의는 서버가 확인한다', () => {
  it('앱이 보낸 required 표시를 믿지 않는다', async () => {
    const { prisma } = signupDb();
    const { service } = signupService(prisma);
    const { sessionId } = await service.startIdentity({});
    const consents = [consent('terms_of_service'), consent('privacy_policy'), consent('sensitive_info', false, false)];
    await expect(service.completeIdentity({ sessionId, callbackToken: 't', consents }))
      .rejects.toMatchObject({ code: 'REQUIRED_CONSENT_MISSING' });
  });

  it('필수 셋에 동의하면 가입되고 광고 거절도 행으로 남는다', async () => {
    const { db, prisma } = signupDb();
    const { service } = signupService(prisma);
    const { sessionId } = await service.startIdentity({});
    const res = await service.completeIdentity({ sessionId, callbackToken: 't', consents: allConsents });
    expect(res).toMatchObject({ isNewUser: true, nextStep: 'basic_profile' });
    expect(db.consents).toHaveLength(4);
    expect(db.consents.find((c) => c.consentType === 'marketing')).toMatchObject({ agreed: false, version: '2026-12-draft' });
  });

  it('가입 종류가 아닌 동의는 거절한다', async () => {
    const { prisma } = signupDb();
    const { service } = signupService(prisma);
    const { sessionId } = await service.startIdentity({});
    await expect(service.completeIdentity({ sessionId, callbackToken: 't', consents: [...allConsents, consent('profile_religion')] }))
      .rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });
});

describe('가입 — 만 나이 (운영자 2027-01-02)', () => {
  async function joinOn(today: string, birthDate: string) {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date(`${today}+09:00`));
    try {
      const { db, prisma } = signupDb();
      const { service } = signupService(prisma, { birthYear: Number(birthDate.slice(0, 4)), birthDate });
      const { sessionId } = await service.startIdentity({});
      return { db, result: await service.completeIdentity({ sessionId, callbackToken: 't', consents: allConsents }).catch((e: unknown) => e) };
    } finally {
      vi.useRealTimers();
    }
  }

  it('만 19세 생일 전날은 가입할 수 없다 — 태어난 해로는 19세여도', async () => {
    const { db, result } = await joinOn('2027-01-02T23:59:00', '2008-01-03');
    expect(result).toMatchObject({ code: 'AGE_NOT_ELIGIBLE' });
    expect(db.users).toHaveLength(0);
  });

  it('만 19세 생일 당일부터 가입되고 생년월일을 남긴다', async () => {
    const { db, result } = await joinOn('2027-01-03T00:01:00', '2008-01-03');
    expect(result).toMatchObject({ isNewUser: true });
    expect(db.users[0].birthDate).toEqual(new Date('2008-01-03T00:00:00Z'));
  });

  it('달력에 없는 생년월일은 받지 않는다', async () => {
    const { result } = await joinOn('2027-01-03T12:00:00', '2000-02-30');
    expect(result).toMatchObject({ code: 'AGE_NOT_ELIGIBLE' });
  });
});

describe('가입 — 재요청과 같은 사람', () => {
  it('같은 세션의 재요청은 같은 계정을 돌려준다', async () => {
    const { db, prisma } = signupDb();
    const { service, identity } = signupService(prisma);
    const { sessionId } = await service.startIdentity({});
    const first = await service.completeIdentity({ sessionId, callbackToken: 't', consents: allConsents });
    const again = await service.completeIdentity({ sessionId, callbackToken: 't', consents: allConsents });
    expect(again).toMatchObject({ accessToken: first.accessToken, isNewUser: true });
    expect(db.users).toHaveLength(1);
    expect(identity.completeVerification).toHaveBeenCalledTimes(1);
  });

  it('같은 세션이라도 인증 결과가 다르면 토큰을 주지 않는다', async () => {
    const { prisma } = signupDb();
    const { service } = signupService(prisma);
    const { sessionId } = await service.startIdentity({});
    await service.completeIdentity({ sessionId, callbackToken: 't', consents: allConsents });
    await expect(service.completeIdentity({ sessionId, callbackToken: 'other', consents: allConsents }))
      .rejects.toMatchObject({ code: 'OTP_INVALID' });
  });

  /** 1번 계정으로 가입한 뒤 같은 사람이 2번 계정으로 온다. person 을 바꾸면 그 상태로 온다 */
  async function comeBackWith(first: Row, second: Row, change: Row = {}) {
    const { db, prisma } = signupDb();
    const { service } = signupService(prisma);
    const a = await service.startIdentity(first as never);
    await service.completeIdentity({ sessionId: a.sessionId, callbackToken: 't', consents: allConsents });
    Object.assign(db.users[0], change);
    const b = await service.startIdentity(second as never);
    return { db, result: service.completeIdentity({ sessionId: b.sessionId, callbackToken: 't', consents: allConsents }) };
  }

  it.each([
    ['카카오로 가입하고 Apple 로', { provider: 'kakao', token: 'one' }, { provider: 'apple', token: 'two' }, 'kakao'],
    ['Apple 로 가입하고 카카오로', { provider: 'apple', token: 'one' }, { provider: 'kakao', token: 'two' }, 'apple'],
    ['카카오로 가입하고 다른 카카오 계정으로', { provider: 'kakao', token: 'one' }, { provider: 'kakao', token: 'two' }, 'kakao'],
  ])('%s 오면 막고 가입한 쪽을 알려 준다 — 새 계정도, 토큰도, 잇기도 없다', async (_, first, second, provider) => {
    const { db, result } = await comeBackWith(first, second);
    // 문의로 잇지 않는다 — 운영자가 로그인 계정을 바꿔 줄 수 없어서 (운영자 2026-12-27)
    await expect(result).rejects.toMatchObject({ code: 'ALREADY_JOINED', details: { provider } });
    expect(Object.keys((await result.catch(e => e)).details)).toEqual(['provider']);
    expect(db.users).toHaveLength(1);
    expect([db.users[0].kakaoId, db.users[0].appleId].filter(Boolean)).toHaveLength(1);
  });

  it('정지된 사람이 다른 계정으로 오면 가입한 쪽을 알려 주지 않고 정지만 알린다', async () => {
    const { result } = await comeBackWith({ provider: 'kakao', token: 'one' }, { provider: 'apple', token: 'two' }, { status: 'suspended', suspensionReason: 'profile' });
    const error = await result.catch((e) => e);
    expect(error.code).toBe('ACCOUNT_SUSPENDED');
    expect(Object.keys(error.details).sort()).toEqual(['inquiryPass', 'reason']);
  });

  it('정지된 사람이 로그인하면 사유의 갈래와 문의할 때 쓸 확인표를 준다 — 로그인 토큰은 주지 않는다', async () => {
    const { db, prisma } = signupDb();
    const { service } = signupService(prisma);
    const a = await service.startIdentity({ provider: 'kakao', token: 'one' });
    await service.completeIdentity({ sessionId: a.sessionId, callbackToken: 't', consents: allConsents });
    Object.assign(db.users[0], { status: 'suspended', suspensionReason: 'profile' });
    await expect(service.loginKakao({ kakaoAccessToken: 'one' })).rejects.toMatchObject({
      code: 'ACCOUNT_SUSPENDED', details: { reason: 'profile', inquiryPass: `account:${db.users[0].id}` },
    });
    // 사유를 고르기 전에 정지된 사람
    db.users[0].suspensionReason = null;
    await expect(service.loginKakao({ kakaoAccessToken: 'one' })).rejects.toMatchObject({ details: { reason: 'other' } });
  });

  it('카카오·Apple 없이 가입한 옛 계정은 막으면 들어올 길이 없어 그대로 로그인한다', async () => {
    const { db, result } = await comeBackWith({}, { provider: 'kakao', token: 'two' });
    expect((await result).isNewUser).toBe(false);
    expect(db.users).toHaveLength(1);
    expect(db.users[0].kakaoId).toBeNull();
  });

  it('같은 계정의 가입 요청이 겹치면 막지 않고 방금 만든 계정으로 로그인한다', async () => {
    const { db, prisma } = signupDb();
    const { service } = signupService(prisma);
    const a = await service.startIdentity({ provider: 'kakao', token: 'one' });
    const b = await service.startIdentity({ provider: 'kakao', token: 'one' });
    await service.completeIdentity({ sessionId: a.sessionId, callbackToken: 't', consents: allConsents });
    expect((await service.completeIdentity({ sessionId: b.sessionId, callbackToken: 't', consents: allConsents })).isNewUser).toBe(false);
    expect(db.users).toHaveLength(1);
  });
});

describe('가입 — Apple', () => {
  it('Apple 로 시작한 가입은 appleId 를 저장한다', async () => {
    const { db, prisma } = signupDb();
    const { service } = signupService(prisma);
    const { sessionId } = await service.startIdentity({ provider: 'apple', token: 'tester2' });
    await service.completeIdentity({ sessionId, callbackToken: 't', consents: allConsents });
    expect(db.users[0]).toMatchObject({ appleId: 'a-tester2', kakaoId: null, loginProvider: 'apple' });
  });

  it('Apple 로그인 — 가입자는 토큰, 미가입은 APPLE_NOT_REGISTERED', async () => {
    const { prisma } = signupDb();
    const { service } = signupService(prisma);
    await expect(service.loginApple({ appleIdentityToken: 'tester2' })).rejects.toMatchObject({ code: 'APPLE_NOT_REGISTERED' });
    const { sessionId } = await service.startIdentity({ provider: 'apple', token: 'tester2' });
    await service.completeIdentity({ sessionId, callbackToken: 't', consents: allConsents });
    const res = await service.loginApple({ appleIdentityToken: 'tester2' });
    expect(res).toMatchObject({ isNewUser: false, nextStep: 'basic_profile' });
  });

  it('이미 Apple 로 가입한 사람이 시작하면 APPLE_ALREADY_REGISTERED', async () => {
    const { prisma } = signupDb();
    const { service } = signupService(prisma);
    const { sessionId } = await service.startIdentity({ provider: 'apple', token: 'tester2' });
    await service.completeIdentity({ sessionId, callbackToken: 't', consents: allConsents });
    await expect(service.startIdentity({ provider: 'apple', token: 'tester2' })).rejects.toMatchObject({ code: 'APPLE_ALREADY_REGISTERED' });
  });
});

describe('로그인 응답의 다음 단계', () => {
  it('카카오 로그인도 가입 단계 계산 하나를 쓴다', async () => {
    const { prisma } = signupDb();
    const { service } = signupService(prisma);
    const { sessionId } = await service.startIdentity({ provider: 'kakao', token: 'tester1' });
    await service.completeIdentity({ sessionId, callbackToken: 't', consents: allConsents });
    expect(await service.loginKakao({ kakaoAccessToken: 'tester1' })).toMatchObject({ isNewUser: false, nextStep: 'basic_profile' });
  });
});
