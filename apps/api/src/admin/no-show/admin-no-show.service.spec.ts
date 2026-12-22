import { Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { FakePrisma } from '../../galpi/testing/fake-prisma';
import type { PrismaService } from '../../prisma/prisma.service';
import type { CurrentAdminData } from '../auth/admin-payload.types';
import { AdminNoShowService } from './admin-no-show.service';

const at = (day: number, hour = 3) => new Date(Date.UTC(2026, 11, day, hour));
const NOW = at(23);
const admin = { adminId: 'admin-1' } as CurrentAdminData;

beforeEach(() => {
  vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
});

async function setup() {
  const db = new FakePrisma();
  for (const id of ['me', 'teller', 'other']) db.addUser({ id });
  const make = (over: Record<string, unknown>) => db.noShowCase.create({ data: { userId: 'me', noticedAt: at(21), triggeredAt: at(18), ...over } });
  return { db, make, service: new AdminNoShowService(db as unknown as PrismaService) };
}

describe('만남 소명 (무시·노쇼·기다림 설계 5.2)', () => {
  it('기다리는 것은 오래된 순이고, 사정을 보내지 않은 안내는 나오지 않는다', async () => {
    const { make, service } = await setup();
    const late = await make({ appealText: '늦게', appealAt: at(22, 5), triggeredAt: at(1) });
    const early = await make({ appealText: '먼저', appealAt: at(22, 1), triggeredAt: at(2) });
    await make({ triggeredAt: at(3) });
    const done = await make({ appealText: '끝', appealAt: at(20), decision: 'accepted', decidedAt: at(21), triggeredAt: at(4) });
    const waiting = await service.list({});
    expect(waiting.items.map((i) => i.id)).toEqual([early.id, late.id]);
    expect(waiting.total).toBe(2);
    expect((await service.list({ status: 'decided' })).items.map((i) => i.id)).toEqual([done.id]);
    expect((await service.list({ status: 'all' })).total).toBe(3);
    expect((await service.list({ status: 'waiting', page: 2, pageSize: 1 })).items.map((i) => i.id)).toEqual([late.id]);
    expect(JSON.stringify(waiting)).not.toContain('먼저');
  });

  it('상세에는 약속 날짜·본인 참석 답·바꾸려 했는지·지난 안내가 있고, 알린 사람과 장소는 없다', async () => {
    const { db, make, service } = await setup();
    const intro = await db.introduction.create({ data: { userAId: 'me', userBId: 'teller', status: 'connected', sentAt: at(1), expiresAt: at(4) } });
    const appt = await db.appointment.create({ data: { introductionId: intro.id, proposerId: 'teller', clientId: 'c1', when: at(15), place: '비밀카페', status: 'confirmed' } });
    await db.appointment.create({ data: { introductionId: intro.id, proposerId: 'me', clientId: 'c2', when: at(16), place: '비밀카페', status: 'declined', revisionOfId: appt.id } });
    await db.appointmentSide.create({ data: { appointmentId: appt.id, userId: 'me', attendance: 'postponed' } });
    await db.appointmentSide.create({ data: { appointmentId: appt.id, userId: 'teller', attendance: 'noShow', answeredAt: at(16) } });
    await make({ triggeredAt: at(1), noticedAt: at(2), decision: 'rejected', decidedAt: at(4), appealAt: at(3) });
    const current = await make({ appointmentIds: [appt.id], appealText: '사정', appealAt: at(22) });
    const detail = await service.detail(current.id as string);
    expect(detail).toMatchObject({
      userId: 'me', appealText: '사정', decision: null,
      appointments: [{ when: at(15), myAttendance: 'postponed', triedToChange: true }],
      past: [{ noticedAt: at(2), appealed: true, decision: 'rejected' }],
    });
    expect(JSON.stringify(detail)).not.toMatch(/teller|비밀카페/);
    await expect(service.detail('없음')).rejects.toMatchObject({ status: 404 });
  });

  it('본인이 바꾸자고 해서 확정된 약속도 바꾸려 한 것으로 보인다', async () => {
    const { db, make, service } = await setup();
    const intro = await db.introduction.create({ data: { userAId: 'me', userBId: 'teller', status: 'connected', sentAt: at(1), expiresAt: at(4) } });
    const mine = await db.appointment.create({ data: { introductionId: intro.id, proposerId: 'me', clientId: 'c1', when: at(15), place: 'x', status: 'confirmed', revisionOfId: 'old' } });
    const theirs = await db.appointment.create({ data: { introductionId: intro.id, proposerId: 'teller', clientId: 'c2', when: at(16), place: 'x', status: 'confirmed', revisionOfId: 'old' } });
    const c = await make({ appointmentIds: [mine.id, theirs.id], appealText: '사정', appealAt: at(22) });
    expect((await service.detail(c.id as string)).appointments.map((a) => a.triedToChange)).toEqual([true, false]);
  });

  it('결정은 한 번만 — 운영 기록도 하나, 메모는 운영자에게만', async () => {
    const { db, make, service } = await setup();
    const c = await make({ appealText: '사정', appealAt: at(22) });
    const decided = await service.decide(c.id as string, { decision: 'reject', memo: ' 확인함 ' }, admin, {}, NOW);
    expect(decided).toMatchObject({ decision: 'rejected', decidedAt: NOW, memo: '확인함' });
    expect(db.noShowCases[0]).toMatchObject({ decidedBy: 'admin-1' });
    await expect(service.decide(c.id as string, { decision: 'accept' }, admin, {}, NOW)).rejects.toMatchObject({ status: 409 });
    expect(db.adminAuditLogs).toHaveLength(1);
    expect(db.adminAuditLogs[0]).toMatchObject({ adminId: 'admin-1', action: 'reject_no_show_appeal', targetType: 'no_show_case', targetId: c.id });
    expect(JSON.stringify(db.adminAuditLogs)).not.toMatch(/사정|확인함/);
  });

  it('사정을 보내지 않은 안내는 결정할 수 없다', async () => {
    const { db, make, service } = await setup();
    const c = await make({});
    await expect(service.decide(c.id as string, { decision: 'accept' }, admin, {}, NOW)).rejects.toMatchObject({ status: 409 });
    expect(db.adminAuditLogs).toHaveLength(0);
  });
});
