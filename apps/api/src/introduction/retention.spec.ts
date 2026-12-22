import { Logger } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GalpiNotifier } from '../galpi/notifier';
import { FakePrisma } from '../galpi/testing/fake-prisma';
import type { PrismaService } from '../prisma/prisma.service';
import { ConductService } from './conduct.service';
import { purgeMeetingRecords } from './retention';
import { kst, RecordingPush } from './testing/members';

const DAY = 86_400_000;
const NOW = kst(4);
const ago = (days: number) => new Date(NOW.getTime() - days * DAY);

beforeEach(() => {
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});

async function setup(withdrawnAt: Date | null) {
  const db = new FakePrisma();
  db.addUser({ id: 'gone', ...(withdrawnAt ? { status: 'withdrawn', withdrawnAt } : {}) });
  db.addUser({ id: 'stay' });
  const intro = await db.introduction.create({ data: { userAId: 'gone', userBId: 'stay', status: 'expired', closedReason: 'cutoff', sentAt: ago(300), expiresAt: ago(297) } });
  for (const userId of ['gone', 'stay']) await db.introductionSide.create({ data: { introductionId: intro.id, userId } });
  const appt = await db.appointment.create({ data: { introductionId: intro.id, proposerId: 'stay', clientId: 'c', when: ago(290), place: '비밀카페', address: '비밀로 1', venueId: 'v1', status: 'confirmed' } });
  await db.appointmentSide.create({ data: { appointmentId: appt.id, userId: 'gone', attendance: 'met', answeredAt: ago(289) } });
  await db.appointmentSide.create({ data: { appointmentId: appt.id, userId: 'stay', attendance: 'noShow', answeredAt: ago(289) } });
  const say = (kind: string, body: string, appointmentId: string | null) => db.personMessage.create({ data: { introductionId: intro.id, senderId: 'stay', clientId: kind, kind, body, appointmentId, createdAt: ago(290) } });
  await say('proposal', '비밀카페에서 만나요', appt.id);
  await say('notice', '비밀카페 약속이 확정됐어요', appt.id);
  await say('text', '비밀카페 앞에서 봐요', null);
  await db.noShowCase.create({ data: { userId: 'gone', appointmentIds: [appt.id], triggeredAt: ago(280), noticedAt: ago(279) } });
  await db.introductionWait.create({ data: { userId: 'gone', days: 3 } });
  return { db, intro };
}
const purge = (db: FakePrisma, now = NOW) => purgeMeetingRecords(db as unknown as PrismaService, now, (_id, error) => { throw error; });
const bodies = (db: FakePrisma) => db.personMessages.map((m) => m.body);

describe('탈퇴한 사람의 만남 기록 (무시·노쇼·기다림 설계 8장)', () => {
  it('탈퇴하고 180일이 지나면 장소·본인 답·안내 기록을 지우고, 상대의 답과 직접 쓴 글은 남긴다', async () => {
    const { db } = await setup(ago(180));
    await purge(db);
    expect(db.appointments[0]).toMatchObject({ place: '', address: null, venueId: null });
    expect(bodies(db)).toEqual(['', '', '비밀카페 앞에서 봐요']);
    expect(db.appointmentSides.map((s) => [s.userId, s.attendance])).toEqual([['stay', 'noShow']]);
    expect(db.noShowCases).toHaveLength(0);
    expect(db.introductionWaits).toHaveLength(0);
  });

  it('180일 전이거나 탈퇴하지 않았으면 그대로다', async () => {
    for (const withdrawnAt of [new Date(ago(180).getTime() + 1), null]) {
      const { db } = await setup(withdrawnAt);
      await purge(db);
      expect(db.appointments[0].place).toBe('비밀카페');
      expect(db.appointmentSides).toHaveLength(2);
      expect(db.noShowCases).toHaveLength(1);
    }
  });

  it('두 사람 사이에 처리되지 않은 신고가 있으면 처리될 때까지 지우지 않는다', async () => {
    for (const [reporterId, targetUserId] of [['stay', 'gone'], ['gone', 'stay']]) {
      const { db } = await setup(ago(200));
      const report = await db.report.create({ data: { reporterId, targetUserId, status: 'reviewing' } });
      await purge(db);
      expect(db.appointments[0].place).toBe('비밀카페');
      expect(db.noShowCases).toHaveLength(1);
      db.reports.find((r) => r.id === report.id)!.status = 'resolved';
      await purge(db);
      expect(db.appointments[0].place).toBe('');
      expect(db.noShowCases).toHaveLength(0);
    }
  });

  it('한 사람을 지우지 못해도 다음 사람은 지운다', async () => {
    const { db } = await setup(ago(200));
    db.addUser({ id: 'aaa', status: 'withdrawn', withdrawnAt: ago(200) });
    db.users.reverse();
    const real = db.introduction.findMany.bind(db.introduction);
    vi.spyOn(db.introduction, 'findMany').mockImplementation((async (args: { where: { userAId?: string } }) => {
      if (args.where.userAId === 'aaa') throw new Error('down');
      return real(args as never);
    }) as never);
    const failed: string[] = [];
    await purgeMeetingRecords(db as unknown as PrismaService, NOW, (id) => failed.push(id));
    expect(failed).toEqual(['aaa']);
    expect(db.appointments[0].place).toBe('');
  });

  it('탈퇴하지 않아도 사정 글은 결정하고 180일 뒤 지운다 — 결정은 남는다', async () => {
    const { db } = await setup(null);
    Object.assign(db.noShowCases[0], { appealText: '사정', appealAt: ago(200), decision: 'accepted', decidedAt: new Date(ago(180).getTime() + 1) });
    await purge(db);
    expect(db.noShowCases[0].appealText).toBe('사정');
    await purge(db, new Date(NOW.getTime() + 1));
    expect(db.noShowCases[0]).toMatchObject({ appealText: null, decision: 'accepted' });
  });

  it('처리되지 않은 신고가 있는 사람의 사정 글은 처리될 때까지 둔다', async () => {
    for (const [reporterId, targetUserId] of [['stay', 'gone'], ['gone', 'stay']]) {
      const { db } = await setup(ago(200));
      Object.assign(db.noShowCases[0], { appealText: '사정', appealAt: ago(200), decision: 'accepted', decidedAt: ago(190) });
      await db.report.create({ data: { reporterId, targetUserId, status: 'pending' } });
      await purge(db);
      expect(db.noShowCases[0].appealText).toBe('사정');
    }
  });

  it('매일 한국 시각 4시 회차에만 돈다', async () => {
    const { db } = await setup(ago(200));
    const prisma = db as unknown as PrismaService;
    const conduct = new ConductService(prisma, new GalpiNotifier(prisma, new RecordingPush()));
    await conduct.runHourly(kst(3), []);
    await conduct.runHourly(kst(5), []);
    expect(db.appointments[0].place).toBe('비밀카페');
    await conduct.runHourly(kst(4), []);
    expect(db.appointments[0].place).toBe('');
  });
});
