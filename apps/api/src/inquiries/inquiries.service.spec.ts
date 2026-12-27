import { Logger } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { POLICY } from '@prologue/shared';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AdminInquiriesService } from '../admin/inquiries/admin-inquiries.service';
import { JwtIssuerService } from '../auth/jwt-issuer.service';
import { FakePrisma } from '../galpi/testing/fake-prisma';
import { purgeMeetingRecords } from '../introduction/retention';
import type { PrismaService } from '../prisma/prisma.service';
import { InquiriesService } from './inquiries.service';

const SECRET = 'test-secret-0123456789abcdef0123456789';
const DAY = 86_400_000;
const admin = { adminId: 'admin-1' } as never;
const input = { body: '사실과 다른 점이 있어요.', email: 'me@example.com' };

beforeEach(() => {
  for (const level of ['log', 'warn'] as const) vi.spyOn(Logger.prototype, level).mockImplementation(() => undefined);
});

function setup() {
  const db = new FakePrisma();
  db.addUser({ id: 'me', status: 'suspended' });
  const prisma = db as unknown as PrismaService;
  const jwtService = new JwtService({});
  const jwt = new JwtIssuerService(jwtService, { get: () => SECRET } as never, prisma);
  return { db, prisma, jwt, jwtService, service: new InquiriesService(prisma, jwt), desk: new AdminInquiriesService(prisma) };
}

describe('로그인하지 못한 사람의 문의', () => {
  it('확인표로 보내면 그 사람의 문의로 남는다 — 종류는 확인표가 정한다', async () => {
    const { db, jwt, service } = setup();
    await service.createWithPass({ ...input, pass: jwt.issueInquiryPass('me', 'account') });
    expect(db.inquiries).toMatchObject([{ userId: 'me', kind: 'account', body: input.body, email: input.email, answeredAt: null }]);
  });

  it('확인표는 로그인 토큰으로 쓸 수 없고, 로그인 토큰도 확인표로 쓸 수 없다', async () => {
    const { db, jwt, jwtService, service } = setup();
    const pass = jwt.issueInquiryPass('me', 'account');
    expect(() => jwtService.verify(pass, { secret: SECRET })).toThrow();
    await expect(service.createWithPass({ ...input, pass: jwt.issueAccessToken({ sub: 'me' }) })).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    expect(db.inquiries).toHaveLength(0);
  });

  it('시간이 지난 확인표와 엉터리 확인표는 받지 않는다', async () => {
    const { jwt, service } = setup();
    vi.useFakeTimers({ now: new Date('2026-12-27T00:00:00Z') });
    const pass = jwt.issueInquiryPass('me', 'account');
    vi.setSystemTime(Date.now() + POLICY.inquiry.passMinutes * 60_000 + 1000);
    await expect(service.createWithPass({ ...input, pass })).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
    vi.useRealTimers();
    await expect(service.createWithPass({ ...input, pass: 'x' })).rejects.toMatchObject({ code: 'UNAUTHORIZED' });
  });
});

describe('문의 남기기', () => {
  it('본문의 연락처와 민감한 말은 가려서 저장하고, 답 받을 이메일은 그대로 둔다', async () => {
    const { db, service } = setup();
    await service.create('me', 'service', { body: '제 번호는 010-1234-5678 이에요', email: ' me@example.com ' });
    expect(db.inquiries[0].body).not.toContain('1234');
    expect(db.inquiries[0].email).toBe('me@example.com');
  });

  it('빈 글과 이메일이 아닌 값은 받지 않는다', async () => {
    const { db, service } = setup();
    await expect(service.create('me', 'service', { ...input, body: '  ' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(service.create('me', 'service', { ...input, email: 'me' })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(db.inquiries).toHaveLength(0);
  });

  it('하루에 받을 수 있는 수를 넘으면 막고, 하루가 지나면 다시 받는다', async () => {
    const { db, service } = setup();
    for (let i = 0; i < POLICY.inquiry.maxPerDay; i++) await service.create('me', 'service', input);
    await expect(service.create('me', 'service', input)).rejects.toMatchObject({ code: 'DAILY_LIMIT_REACHED' });
    db.addUser({ id: 'other' });
    await service.create('other', 'service', input);
    for (const row of db.inquiries) row.createdAt = new Date(Date.now() - DAY - 1);
    await service.create('me', 'service', input);
    expect(db.inquiries).toHaveLength(POLICY.inquiry.maxPerDay + 2);
  });
});

describe('운영 도구의 문의', () => {
  it('기다리는 것은 오래된 순이고, 목록에는 글과 이메일이 없다', async () => {
    const { db, service, desk } = setup();
    for (const body of ['늦게', '먼저', '끝']) await service.create('me', 'service', { ...input, body });
    db.inquiries.forEach((row, i) => { row.createdAt = new Date(Date.UTC(2026, 11, [3, 1, 2][i])); });
    db.inquiries[2].answeredAt = new Date();
    const waiting = await desk.list({});
    expect(waiting.items.map((i) => i.id)).toEqual([db.inquiries[1].id, db.inquiries[0].id]);
    expect(waiting.total).toBe(2);
    expect(JSON.stringify(waiting)).not.toMatch(/먼저|example/);
    expect((await desk.list({ status: 'answered' })).total).toBe(1);
  });

  it('상세에는 글·이메일과 그 사람의 계정 상태·정지 사유가 있다', async () => {
    const { db, service, desk } = setup();
    db.users[0].suspensionReason = 'money';
    await service.create('me', 'service', input);
    expect(await desk.detail(db.inquiries[0].id)).toMatchObject({ body: input.body, email: input.email, user: { id: 'me', status: 'suspended', suspensionReason: 'money' } });
    await expect(desk.detail('none')).rejects.toMatchObject({ code: 'NOT_FOUND' });
  });

  it('답했다고 한 번만 표시하고 기록을 남긴다 — 기록에 글과 이메일은 없다', async () => {
    const { db, service, desk } = setup();
    await service.create('me', 'service', input);
    const id = db.inquiries[0].id as string;
    expect(await desk.answer(id, { memo: ' 확인함 ' }, admin)).toMatchObject({ memo: '확인함' });
    expect(db.inquiries[0]).toMatchObject({ answeredBy: 'admin-1', answeredAt: expect.any(Date) });
    await expect(desk.answer(id, {}, admin)).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    expect(db.adminAuditLogs).toHaveLength(1);
    expect(JSON.stringify(db.adminAuditLogs)).not.toMatch(/사실과|example/);
  });
});

it('답한 문의는 보관 기간이 지나면 이메일까지 통째로 지우고, 답하지 않은 문의는 남긴다', async () => {
  const { db, prisma, service } = setup();
  for (let i = 0; i < 3; i++) await service.create('me', 'service', input);
  const now = new Date();
  const old = new Date(now.getTime() - POLICY.privacy.inquiryRetentionDays * DAY);
  db.inquiries[0].answeredAt = old;
  db.inquiries[1].answeredAt = new Date(old.getTime() + 1);
  db.inquiries[2].createdAt = new Date(old.getTime() - 100 * DAY);
  const kept = [db.inquiries[1].id, db.inquiries[2].id];
  await purgeMeetingRecords(prisma, now, (_id, error) => { throw error; });
  expect(db.inquiries.map((r) => r.id)).toEqual(kept);
});
