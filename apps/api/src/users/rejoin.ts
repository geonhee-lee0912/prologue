import type { Prisma } from '@prisma/client';
import { POLICY, type SuspensionReason } from '@prologue/shared';

/**
 * 탈퇴와 재가입 (운영자 결정 2026-12-25)
 * - 탈퇴한 사람은 바로 다시 가입한다. 새 계정이고 프로필·대화는 잇지 않는다
 * - 이용이 정지된 사람은 탈퇴해도 POLICY.privacy.rejoinBlockYears 동안 막는다
 * - 처리되지 않은 신고를 받은 채 탈퇴했으면 처리될 때까지 미룬다
 * - 차단·신고한 사이·노쇼 기록은 새 계정으로 옮긴다. 무료 체험을 쓴 사실은 결제 작업이 rejoinedFromId 를 따라 읽는다
 */
type Tx = Prisma.TransactionClient;

export function rejoinBlockUntil(since: Date): Date {
  const until = new Date(since);
  until.setUTCFullYear(until.getUTCFullYear() + POLICY.privacy.rejoinBlockYears);
  return until;
}

async function blockRejoin(tx: Tx, userId: string, since: Date): Promise<void> {
  const ciHash = (await tx.userAuth.findUnique({ where: { userId } }))?.identityCiHash;
  if (!ciHash) return;
  await tx.rejoinBlock.deleteMany({ where: { ciHash } });
  await tx.rejoinBlock.create({ data: { ciHash, since, until: rejoinBlockUntil(since) } });
}

/** 탈퇴 — 로그인 계정과 번호를 놓아 바로 다시 가입할 수 있게 한다. 이미 탈퇴했으면 false */
export async function withdrawUser(tx: Tx, userId: string, now: Date): Promise<boolean> {
  // 번호 칸은 비울 수 없어 다시 쓰일 수 없는 값으로 바꾼다
  // 생년월일은 나이 계산에만 쓰던 것이라 탈퇴하면 지운다 (운영자 2027-01-02)
  const data = { status: 'withdrawn', suspensionReason: null, withdrawnAt: now, kakaoId: null, appleId: null, phoneHash: `withdrawn:${userId}`, birthDate: null } as const;
  // 운영자의 정지와 겹쳐도 정지 사실을 놓치지 않게 정지된 경우부터 본다
  const suspended = (await tx.user.updateMany({ where: { id: userId, status: 'suspended' }, data })).count > 0;
  if (!suspended && !(await tx.user.updateMany({ where: { id: userId, status: { in: ['pending', 'active'] } }, data })).count) return false;
  if (suspended) await blockRejoin(tx, userId, now);
  await tx.refreshToken.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: now } });
  return true;
}

/** 정지 — 사유는 본인에게 큰 갈래로만 알린다. 이미 탈퇴한 사람이면 계정은 그대로 두고 재가입을 막는다 */
export async function suspendUser(tx: Tx, userId: string, reason: SuspensionReason, now: Date): Promise<void> {
  const { count } = await tx.user.updateMany({ where: { id: userId, status: { not: 'withdrawn' } }, data: { status: 'suspended', suspensionReason: reason } });
  if (!count) await blockRejoin(tx, userId, now);
}

/** 본인인증을 마친 사람이 새로 가입해도 되는가. leftId — 같은 사람의 탈퇴한 계정 */
export async function rejoinVerdict(db: Pick<Tx, 'rejoinBlock' | 'report'>, ciHash: string, leftId: string | null, now: Date): Promise<'ok' | 'blocked' | 'held'> {
  const block = await db.rejoinBlock.findUnique({ where: { ciHash } });
  if (block && block.until > now) return 'blocked';
  if (!leftId) return 'ok';
  const open = await db.report.findFirst({ where: { targetUserId: leftId, status: { in: ['pending', 'reviewing'] } } });
  return open ? 'held' : 'ok';
}

/** 지금 쓰는 계정 — 탈퇴한 뒤 다시 가입했으면 새 계정을 따라간다. 옛 대화방에서 온 신고·차단이 지금 계정에 닿게 */
export async function currentUserId(db: Pick<Tx, 'user'>, userId: string): Promise<string> {
  let id = userId;
  for (;;) {
    const next = await db.user.findUnique({ where: { rejoinedFromId: id }, select: { id: true } });
    if (!next) return id;
    id = next.id;
  }
}

/** 앞 계정의 차단·신고·노쇼 안내를 새 계정으로 옮긴다 */
export async function carryOver(tx: Tx, from: string, to: string): Promise<void> {
  const [blocks, filed, received] = await Promise.all([
    Promise.all([tx.block.findMany({ where: { blockedId: from } }), tx.block.findMany({ where: { blockerId: from } })]),
    tx.report.findMany({ where: { reporterId: from } }),
    tx.report.findMany({ where: { targetUserId: from } }),
  ]);
  // 소개한 적 있는 사이는 다시 소개하지 않았는데 새 계정에는 그 기록이 없다 — 신고한 사이는 차단으로 이어 다시 만나지 않게 한다
  const pairs = [
    ...blocks.flat(),
    ...[...filed, ...received].map((r) => ({ blockerId: r.reporterId, blockedId: r.targetUserId, createdAt: r.createdAt })),
  ].map((b) => ({ blockerId: b.blockerId === from ? to : b.blockerId, blockedId: b.blockedId === from ? to : b.blockedId, createdAt: b.createdAt }));
  const made = new Set<string>();
  for (const pair of pairs) {
    const key = `${pair.blockerId} ${pair.blockedId}`;
    if (made.has(key)) continue;
    made.add(key);
    await tx.block.create({ data: pair });
  }
  await tx.report.updateMany({ where: { reporterId: from }, data: { reporterId: to } });
  await tx.report.updateMany({ where: { targetUserId: from }, data: { targetUserId: to } });
  await tx.noShowCase.updateMany({ where: { userId: from }, data: { userId: to } });
}
