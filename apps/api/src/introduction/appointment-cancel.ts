import { type AppointmentStatusDto, toCancelOnEnd } from '@prologue/shared';
import type { Prisma } from '@prisma/client';

/**
 * 대화가 끝나거나 끊길 때 — 시각이 아직 안 온 확정 약속과 답 기다리는 제안을 취소한다. 안내 줄은 남기지 않는다
 * (약속과 만남 설계 6장, 앱 endConnection 과 같다). 부르는 쪽의 트랜잭션 안에서
 */
export async function cancelFutureAppointments(tx: Pick<Prisma.TransactionClient, 'appointment'>, introductionId: string, now: Date): Promise<void> {
  const list = await tx.appointment.findMany({ where: { introductionId, status: { in: ['pending', 'confirmed'] } } });
  const ids = toCancelOnEnd(list.map((a) => ({ id: a.id, proposerId: a.proposerId, when: a.when, place: a.place, status: a.status as AppointmentStatusDto })), now);
  if (ids.length) await tx.appointment.updateMany({ where: { id: { in: ids } }, data: { status: 'cancelled', decidedAt: now } });
}
