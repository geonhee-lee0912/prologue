import { describe, expect, it } from 'vitest';
import { FakePrisma } from '../galpi/testing/fake-prisma';
import type { PrismaService } from '../prisma/prisma.service';
import { RecordedOutsideFacts } from './outside-facts';
import { kst } from './testing/members';

const NOW = kst(12);
const HOUR = 3_600_000;
const make = (db: FakePrisma) => new RecordedOutsideFacts(db as unknown as PrismaService);

async function letter(db: FakePrisma, over: Record<string, unknown>, theirs: Record<string, unknown> = {}) {
  const intro = await db.introduction.create({ data: { userAId: 'me', userBId: 'you', sentAt: kst(9, 10), expiresAt: kst(9, 13), ...over } });
  await db.introductionSide.create({ data: { introductionId: intro.id, userId: 'me' } });
  await db.introductionSide.create({ data: { introductionId: intro.id, userId: 'you', ...theirs } });
  return intro;
}

describe('힘든 순간 (무시·노쇼·기다림 설계 7장)', () => {
  it('아무 일도 없으면 비어 있고, 구독 여부는 모름이다', async () => {
    expect(await make(new FakePrisma()).forUser('me', NOW)).toEqual({ member: null, trialActive: false, lastHardMomentAt: null });
  });

  it('넘겨짐과 상대의 노쇼에 답한 때 중 나중 것', async () => {
    const db = new FakePrisma();
    const intro = await letter(db, { status: 'passed', closedReason: 'pass' }, { answer: 'pass', answeredAt: kst(9, 11) });
    expect((await make(db).forUser('me', NOW)).lastHardMomentAt).toEqual(kst(9, 11));
    expect((await make(db).forUser('you', NOW)).lastHardMomentAt).toBeNull();
    const appt = await db.appointment.create({ data: { introductionId: intro.id, proposerId: 'me', clientId: 'c', when: kst(9, 14), place: '카페' } });
    await db.appointmentSide.create({ data: { appointmentId: appt.id, userId: 'me', attendance: 'noShow', answeredAt: kst(9, 15) } });
    expect((await make(db).forUser('me', NOW)).lastHardMomentAt).toEqual(kst(9, 15));
  });

  it('노쇼 안내 중과 멈춘 동안은 계속 지금이고, 끝나면 안내받은 때다', async () => {
    const db = new FakePrisma();
    await db.noShowCase.create({ data: { userId: 'me', triggeredAt: kst(9, 1), noticedAt: kst(10, 14) } });
    expect((await make(db).forUser('me', NOW)).lastHardMomentAt).toEqual(NOW);
    expect((await make(db).forUser('me', new Date(NOW.getTime() + 60 * 24 * HOUR))).lastHardMomentAt).toEqual(kst(10, 14));
  });
});
