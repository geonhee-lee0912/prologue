import { POLICY } from '@prologue/shared';
import type { PrismaService } from '../prisma/prisma.service';

const DAY_MS = 24 * 60 * 60 * 1000;

type Db = Pick<PrismaService, 'user' | 'introduction' | 'report' | 'noShowCase' | 'rejoinBlock' | 'inquiry' | '$transaction'>;

/**
 * 만남 기록 지우기 (무시·노쇼·기다림 설계 8장) — 탈퇴하고 180일이 지난 사람이 낀 약속의 장소와 본인 답·안내 기록,
 * 결정하고 180일이 지난 사정 글. 처리되지 않은 신고가 있는 상대와의 기록은 처리될 때까지 둔다.
 * 상대의 참석 답·후기와 두 사람이 직접 쓴 글은 건드리지 않는다. 기간이 끝난 재가입 막기 기록과 답한 지 오래된 문의도 여기서 지운다
 */
export async function purgeMeetingRecords(db: Db, now: Date, onError: (userId: string, error: unknown) => void): Promise<void> {
  await db.rejoinBlock.deleteMany({ where: { until: { lte: now } } });
  await db.inquiry.deleteMany({ where: { answeredAt: { lte: new Date(now.getTime() - POLICY.privacy.inquiryRetentionDays * DAY_MS) } } });
  const before = new Date(now.getTime() - POLICY.privacy.meetingRecordRetentionDays * DAY_MS);
  // 신고를 읽는 데 필요할 수 있어, 처리되지 않은 신고에 걸린 사람의 사정 글은 처리될 때까지 둔다
  const open = await db.report.findMany({ where: { status: { in: ['pending', 'reviewing'] } } });
  const held = new Set(open.flatMap((r) => [r.reporterId, r.targetUserId]));
  const due = await db.noShowCase.findMany({ where: { decidedAt: { lte: before }, appealText: { not: null } } });
  await db.noShowCase.updateMany({ where: { id: { in: due.filter((c) => !held.has(c.userId)).map((c) => c.id) } }, data: { appealText: null } });

  const gone = await db.user.findMany({ where: { status: 'withdrawn', withdrawnAt: { lte: before } }, select: { id: true } });
  for (const { id } of gone) {
    // 한 사람을 지우지 못해도 다음 사람은 지운다 — 못 지운 사람은 다음 날 다시
    try {
      await purgeOne(db, id);
    } catch (error) {
      onError(id, error);
    }
  }
}

async function purgeOne(db: Db, userId: string): Promise<void> {
  const [asA, asB, filed, received] = await Promise.all([
    db.introduction.findMany({ where: { userAId: userId } }),
    db.introduction.findMany({ where: { userBId: userId } }),
    db.report.findMany({ where: { reporterId: userId, status: { in: ['pending', 'reviewing'] } } }),
    db.report.findMany({ where: { targetUserId: userId, status: { in: ['pending', 'reviewing'] } } }),
  ]);
  const held = new Set([...filed.map((r) => r.targetUserId), ...received.map((r) => r.reporterId)]);
  const intros = [...asA.map((i) => ({ id: i.id, partnerId: i.userBId })), ...asB.map((i) => ({ id: i.id, partnerId: i.userAId }))];
  const introductionId = { in: intros.filter((i) => !held.has(i.partnerId)).map((i) => i.id) };
  await db.$transaction(async (tx) => {
    const appointments = await tx.appointment.findMany({ where: { introductionId } });
    await tx.appointment.updateMany({ where: { introductionId }, data: { place: '', address: null, venueId: null } });
    await tx.personMessage.updateMany({ where: { introductionId, kind: { in: ['proposal', 'notice'] } }, data: { body: '' } });
    await tx.appointmentSide.deleteMany({ where: { userId, appointmentId: { in: appointments.map((a) => a.id) } } });
    // 안내의 근거가 된 약속 중 하나라도 신고가 걸려 있으면 안내도 함께 둔다
    if (held.size === 0) await tx.noShowCase.deleteMany({ where: { userId } });
    await tx.introductionWait.deleteMany({ where: { userId } });
  });
}
