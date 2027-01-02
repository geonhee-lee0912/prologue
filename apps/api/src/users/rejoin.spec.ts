import { Logger } from '@nestjs/common';
import { POLICY } from '@prologue/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminReportsService } from '../admin/reports/admin-reports.service';
import { AdminUsersService } from '../admin/users/admin-users.service';
import { AuthService } from '../auth/auth.service';
import { SessionStoreService } from '../auth/session-store.service';
import { hashPhone } from '../auth/phone-hash.util';
import { FakePrisma } from '../galpi/testing/fake-prisma';
import { loadNoShowStories } from '../introduction/conduct-facts';
import { RoomsService } from '../introduction/rooms.service';
import { purgeMeetingRecords } from '../introduction/retention';
import type { PrismaService } from '../prisma/prisma.service';
import { currentUserId, rejoinBlockUntil } from './rejoin';
import { UsersService } from './users.service';

const PEPPER = 'test-pepper-0123456789abcdef0123456789';
const PHONE = '01000000001';
const DAY = 86_400_000;
const consent = (type: string) => ({ type, agreed: true, required: true, version: 'v' });
const consents = ['terms_of_service', 'privacy_policy', 'sensitive_info'].map(consent);

beforeEach(() => {
  for (const level of ['log', 'warn'] as const) vi.spyOn(Logger.prototype, level).mockImplementation(() => undefined);
});

function setup(over: Record<string, unknown> = {}) {
  const db = new FakePrisma();
  db.addUser({ id: 'old', ciHash: 'ci-1', phoneHash: hashPhone(PHONE, PEPPER), kakaoId: 'k-t', ...over });
  db.addUser({ id: 'her', ciHash: 'ci-2' });
  const prisma = db as unknown as PrismaService;
  let n = 0;
  const identity = {
    startVerification: async () => ({ sessionId: `s${++n}`, redirectUrl: 'mock' }),
    completeVerification: async () => ({ ciHash: 'ci-1', phoneNumber: PHONE, birthYear: 1990, birthDate: '1990-03-01', gender: 'male', verifiedAt: new Date() }),
  };
  const jwt = { issueAccessToken: ({ sub }: { sub: string }) => `access:${sub}`, issueRefreshToken: async () => 'refresh', issueInquiryPass: (userId: string, kind: string) => `${kind}:${userId}` };
  const auth = new AuthService(identity as never, {} as never, new SessionStoreService(), {} as never, prisma, jwt as never,
    { getUserInfo: async (t: string) => ({ kakaoId: `k-${t}` }) } as never,
    { get: () => PEPPER } as never, {} as never, { nextStepFor: async () => 'basic_profile' } as never);
  const users = new UsersService(prisma, {} as never);
  const join = async () => {
    const { sessionId } = await auth.startIdentity({ provider: 'kakao', token: 't' });
    return auth.completeIdentity({ sessionId, callbackToken: 'c', consents });
  };
  return { db, prisma, auth, users, join, newest: () => db.users[db.users.length - 1] };
}
const admin = { adminId: 'admin-1' } as never;
const report = (db: FakePrisma, data: Record<string, unknown>) => db.report.create({ data: { reporterId: 'her', targetUserId: 'old', reportType: 'rude_message', status: 'pending', ...data } });

describe('탈퇴한 사람의 재가입 (운영자 결정 2026-12-25)', () => {
  it('탈퇴하면 같은 카카오 계정·번호·본인인증으로 바로 새 계정을 만든다 — 옛 계정과 이어 둔다', async () => {
    const { db, auth, users, join, newest } = setup();
    db.users[0].birthDate = new Date('1990-03-01T00:00:00Z');
    await users.withdraw('old');
    // 생년월일은 나이 계산에만 쓰던 것이라 지운다 (운영자 2027-01-02)
    expect(db.users[0]).toMatchObject({ status: 'withdrawn', kakaoId: null, appleId: null, birthDate: null });
    expect(db.users[0].phoneHash).not.toBe(hashPhone(PHONE, PEPPER));
    await expect(auth.loginKakao({ kakaoAccessToken: 't' })).rejects.toMatchObject({ code: 'KAKAO_NOT_REGISTERED' });
    expect(await join()).toMatchObject({ isNewUser: true });
    expect(newest()).toMatchObject({ status: 'pending', kakaoId: 'k-t', rejoinedFromId: 'old' });
    expect(newest().id).not.toBe('old');
    expect(db.userAuths.filter((a) => a.identityCiHash === 'ci-1').map((a) => a.userId)).toEqual([newest().id]);
    expect(db.rejoinBlocks).toHaveLength(0);
    // 다시 탈퇴해도 또 가입할 수 있다
    await users.withdraw(newest().id);
    expect(await join()).toMatchObject({ isNewUser: true });
  });

  it('정지된 사람이 탈퇴하면 3년 동안 막고, 식별값·날짜만 남긴다', async () => {
    const { db, users, join } = setup({ status: 'suspended' });
    await users.withdraw('old');
    expect(db.users[0].status).toBe('withdrawn');
    expect(Object.keys(db.rejoinBlocks[0]).sort()).toEqual(['ciHash', 'since', 'until']);
    expect(db.rejoinBlocks[0].until.getFullYear() - db.rejoinBlocks[0].since.getFullYear()).toBe(POLICY.privacy.rejoinBlockYears);
    await expect(join()).rejects.toMatchObject({ code: 'ACCOUNT_SUSPENDED' });
    expect(db.users).toHaveLength(2);
    // 기간이 지나면 받는다
    db.rejoinBlocks[0].until = new Date(Date.now() - 1);
    expect(await join()).toMatchObject({ isNewUser: true });
  });

  it('막는 기간은 3년이다', () => {
    expect(rejoinBlockUntil(new Date('2026-12-25T00:00:00Z'))).toEqual(new Date('2029-12-25T00:00:00Z'));
  });

  it('기간이 지난 재가입 막기 기록은 매일 지운다', async () => {
    const { db, prisma } = setup();
    const now = new Date();
    await db.rejoinBlock.create({ data: { ciHash: 'x', since: now, until: now } });
    await db.rejoinBlock.create({ data: { ciHash: 'y', since: now, until: new Date(now.getTime() + 1) } });
    await purgeMeetingRecords(prisma, now, (_id, e) => { throw e; });
    expect(db.rejoinBlocks.map((b) => b.ciHash)).toEqual(['y']);
  });

  it('처리되지 않은 신고가 있으면 결론이 날 때까지 미루고, 까닭은 말하지 않는다', async () => {
    for (const status of ['pending', 'reviewing']) {
      const { db, users, join } = setup();
      await report(db, { status });
      await users.withdraw('old');
      const error = await join().catch((e: unknown) => e);
      expect(error).toMatchObject({ code: 'REJOIN_ON_HOLD' });
      expect((error as Error).message).not.toMatch(/신고/);
      db.reports[0].status = 'rejected';
      expect(await join()).toMatchObject({ isNewUser: true });
    }
  });

  it('내가 한 신고가 처리 중인 것은 재가입을 막지 않는다', async () => {
    const { db, users, join } = setup();
    await report(db, { reporterId: 'old', targetUserId: 'her' });
    await users.withdraw('old');
    expect(await join()).toMatchObject({ isNewUser: true });
  });

  it('탈퇴한 뒤 신고가 정지로 끝나면 재가입이 막히고, 계정은 탈퇴한 그대로다', async () => {
    const { db, prisma, users, join } = setup();
    const { id } = await report(db, {});
    await users.withdraw('old');
    const reports = new AdminReportsService(prisma);
    vi.spyOn(reports, 'getDetail').mockResolvedValue({} as never);
    await reports.resolve(id as string, { action: 'resolve_suspended', suspensionReason: 'conversation' }, admin);
    expect(db.users[0].status).toBe('withdrawn');
    await expect(join()).rejects.toMatchObject({ code: 'ACCOUNT_SUSPENDED' });
  });

  it('탈퇴하지 않은 사람은 전처럼 정지된다', async () => {
    const { db, prisma } = setup();
    const service = new AdminUsersService(prisma);
    vi.spyOn(service, 'getDetail').mockResolvedValue({} as never);
    await service.setStatus('old', { status: 'suspended', suspensionReason: 'single' }, admin);
    expect(db.users[0]).toMatchObject({ status: 'suspended', suspensionReason: 'single' });
    expect(db.rejoinBlocks).toHaveLength(0);
    expect(db.adminAuditLogs[0].metadata).toMatchObject({ suspensionReason: 'single' });
    // 풀면 사유도 지운다
    await service.setStatus('old', { status: 'active' }, admin);
    expect(db.users[0]).toMatchObject({ status: 'active', suspensionReason: null });
  });

  it('사유를 고르지 않으면 정지하지 않는다 — 회원 화면과 신고 처리 모두', async () => {
    const { db, prisma } = setup();
    await expect(new AdminUsersService(prisma).setStatus('old', { status: 'suspended' }, admin)).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    const { id } = await report(db, {});
    for (const dto of [{ action: 'resolve_suspended' }, { action: 'resolve_warned', suspendTarget: true }] as const) {
      await expect(new AdminReportsService(prisma).resolve(id as string, dto, admin)).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    }
    expect(db.users[0].status).toBe('active');
    expect(db.reports[0].status).toBe('pending');
  });

  it('정지된 채 탈퇴하면 사유는 남기지 않고, 다시 가입하려 하면 그 밖의 사유와 확인표를 준다', async () => {
    const { db, users, join } = setup({ status: 'suspended' });
    db.users[0].suspensionReason = 'money';
    await users.withdraw('old');
    expect(db.users[0].suspensionReason).toBeNull();
    await expect(join()).rejects.toMatchObject({ details: { reason: 'other', inquiryPass: 'account:old' } });
  });
});

describe('다시 가입한 사람에게 이어 두는 것', () => {
  it('차단은 양쪽 방향 모두, 신고한 사이도 차단으로 잇는다 — 다시 소개되지 않게', async () => {
    const { db, users, join, newest } = setup();
    for (const id of ['blockedMe', 'iBlocked', 'reportedMe']) db.addUser({ id });
    const at = new Date('2026-11-01T00:00:00Z');
    await db.block.create({ data: { blockerId: 'blockedMe', blockedId: 'old', createdAt: at } });
    await db.block.create({ data: { blockerId: 'old', blockedId: 'iBlocked', createdAt: at } });
    await report(db, { reporterId: 'reportedMe', status: 'resolved', createdAt: at });
    await report(db, { reporterId: 'blockedMe', status: 'resolved', createdAt: at });
    await users.withdraw('old');
    await join();
    const me = newest().id;
    const mine = db.blocks.filter((b) => b.blockerId === me || b.blockedId === me);
    expect(mine.map((b) => [b.blockerId, b.blockedId])).toEqual([['blockedMe', me], [me, 'iBlocked'], ['reportedMe', me]]);
    expect(mine.every((b) => +b.createdAt === +at)).toBe(true);
    // 신고 기록도 그 사람을 따라간다
    expect(db.reports.map((r) => r.targetUserId)).toEqual([me, me]);
  });

  it('노쇼 안내와 멈춤, 상대의 "나오지 않았어요" 답이 새 계정으로 이어진다', async () => {
    const { db, prisma, users, join, newest } = setup();
    const when = new Date(Date.now() - 5 * DAY);
    const intro = await db.introduction.create({ data: { userAId: 'her', userBId: 'old', status: 'connected', sentAt: when, expiresAt: when } });
    const appointment = await db.appointment.create({ data: { introductionId: intro.id, proposerId: 'her', clientId: 'c', when, place: 'p', status: 'confirmed' } });
    await db.appointmentSide.create({ data: { appointmentId: appointment.id, userId: 'her', attendance: 'noShow', answeredAt: when } });
    await db.noShowCase.create({ data: { userId: 'old', appointmentIds: ['before'], triggeredAt: when, noticedAt: when } });
    await users.withdraw('old');
    await join();
    await users.withdraw(newest().id);
    await join();
    const stories = await loadNoShowStories(prisma);
    expect([...stories.keys()]).toEqual([newest().id]);
    expect(db.noShowCases.map((c) => c.userId)).toEqual([newest().id]);
  });

  it('닫힌 대화방에서 뒤늦게 온 신고와 차단은 다시 가입한 지금 계정에 닿는다', async () => {
    const { db, prisma, users, join, newest } = setup();
    const when = new Date();
    const intro = await db.introduction.create({ data: { userAId: 'her', userBId: 'old', status: 'connected', connectedAt: when, sentAt: when, expiresAt: when } });
    await users.withdraw('old');
    await join();
    await new RoomsService(prisma, ...([] as never[] as [])).report('her', intro.id as string, { reportType: 'rude_message' } as never);
    expect(db.reports[0].targetUserId).toBe(newest().id);
    expect(await currentUserId(prisma, 'old')).toBe(newest().id);
  });
});
