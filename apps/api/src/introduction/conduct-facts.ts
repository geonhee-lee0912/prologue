import type { IntroductionWait, NoShowCase, Prisma } from '@prisma/client';
import { caseStage, type LetterFact, type NoShowStory, type SafetyMark, type SafetyMarks, slowedNow, type SlowRange, slowRanges, undelivered } from './conduct-rules';
import { type History, kstDayStart, kstWeekStart } from './rules';

/** 판정에 쓰는 한 사람의 기록 (무시·노쇼·기다림 설계 9.1) */
export interface Conduct {
  facts: LetterFact[];
  safety: SafetyMarks;
  /** 내가 한 차단만 */
  myBlocks: SafetyMark[];
  cases: NoShowCase[];
  wait: IntroductionWait | null;
}

type FactsDb = Pick<Prisma.TransactionClient, 'introduction' | 'introductionSide' | 'user' | 'block' | 'report' | 'noShowCase' | 'introductionWait'>;

const NO_ANSWER = { sharedAt: null, answer: null, answeredAt: null };

export async function loadConduct(db: FactsDb, ids: string[]): Promise<Map<string, Conduct>> {
  const [mySides, blocksBy, blocksAgainst, reports, cases, waits] = await Promise.all([
    db.introductionSide.findMany({ where: { userId: { in: ids } } }),
    db.block.findMany({ where: { blockerId: { in: ids } } }),
    db.block.findMany({ where: { blockedId: { in: ids } } }),
    db.report.findMany({ where: { reporterId: { in: ids }, status: { not: 'rejected' } } }),
    db.noShowCase.findMany({ where: { userId: { in: ids } } }),
    db.introductionWait.findMany({ where: { userId: { in: ids } } }),
  ]);
  const introIds = [...new Set(mySides.map((s) => s.introductionId))];
  const [intros, sides] = await Promise.all([
    db.introduction.findMany({ where: { id: { in: introIds } } }),
    db.introductionSide.findMany({ where: { introductionId: { in: introIds } } }),
  ]);
  const gone = await db.user.findMany({
    where: { id: { in: [...new Set(intros.flatMap((i) => [i.userAId, i.userBId]))] }, status: { in: ['suspended', 'withdrawn'] } },
    select: { id: true, status: true, withdrawnAt: true },
  });
  const goneAt = new Map(gone.map((u) => [u.id, (u.status === 'withdrawn' && u.withdrawnAt) || new Date(0)]));
  const introById = new Map(intros.map((i) => [i.id, i]));
  const sideOf = new Map(sides.map((s) => [`${s.introductionId} ${s.userId}`, s]));

  const map = new Map<string, Conduct>(ids.map((id) => [id, { facts: [], safety: { reports: [], blocks: [] }, myBlocks: [], cases: [], wait: null }]));
  for (const mine of mySides) {
    const intro = introById.get(mine.introductionId);
    if (!intro) continue;
    const partnerId = intro.userAId === mine.userId ? intro.userBId : intro.userAId;
    map.get(mine.userId)?.facts.push({ ...intro, partnerId, partnerGoneAt: goneAt.get(partnerId) ?? null, mine, theirs: sideOf.get(`${intro.id} ${partnerId}`) ?? NO_ANSWER });
  }
  for (const b of blocksBy) {
    const mark = { partnerId: b.blockedId, at: b.createdAt };
    map.get(b.blockerId)?.safety.blocks.push(mark);
    map.get(b.blockerId)?.myBlocks.push(mark);
  }
  for (const b of blocksAgainst) map.get(b.blockedId)?.safety.blocks.push({ partnerId: b.blockerId, at: b.createdAt });
  for (const r of reports) map.get(r.reporterId)?.safety.reports.push({ partnerId: r.targetUserId, at: r.createdAt });
  for (const c of cases) map.get(c.userId)?.cases.push(c);
  for (const w of waits) map.get(w.userId)!.wait = w;
  return map;
}

/** 편지·차단 기록 — 상대가 할 일을 하지 않아 닫힌 편지는 상한과 지난 편지에서 뺀다 (무시·노쇼·기다림 설계 6.1) */
export function historyOf(conduct: Conduct, now: Date): History & { lastLetterAt: Date | null } {
  const dayStart = kstDayStart(now);
  const weekStart = kstWeekStart(now);
  const received = conduct.facts.filter((f) => !undelivered(f));
  return {
    unanswered: conduct.facts.some((f) => f.status === 'open' && f.mine.answer === null),
    lettersToday: received.filter((f) => f.sentAt >= dayStart).length,
    lettersThisWeek: received.filter((f) => f.sentAt >= weekStart).length,
    pairedWith: new Set(conduct.facts.map((f) => f.partnerId)),
    blockedWith: new Set(conduct.safety.blocks.map((b) => b.partnerId)),
    lastLetterAt: received.reduce<Date | null>((last, f) => (!last || f.sentAt > last ? f.sentAt : last), null),
  };
}

/** 답 없이 지나간 일이 거듭돼 지금 편지가 준 기간 */
export function slowedOf(conduct: Conduct, me: string, now: Date): SlowRange | null {
  return slowedNow(slowRanges(conduct.facts, conduct.safety, me, conduct.wait?.slowNotedFrom ?? null), now);
}

/** 노쇼로 지금 멈춰 있는가 */
export function noShowPaused(cases: NoShowCase[], now: Date): boolean {
  return cases.some((c) => caseStage(c, now)?.stage === 'paused');
}

/** 상대가 "나오지 않았어요"라고 답한 약속 — 그 답을 받은 사람마다. 탈퇴하고 다시 가입했으면 지금 계정으로 모은다 */
export async function loadNoShowStories(db: Pick<Prisma.TransactionClient, 'appointment' | 'appointmentSide' | 'introduction' | 'user'>): Promise<Map<string, NoShowStory[]>> {
  const told = await db.appointmentSide.findMany({ where: { attendance: 'noShow' } });
  const appointments = await db.appointment.findMany({ where: { id: { in: [...new Set(told.map((s) => s.appointmentId))] } } });
  const intros = await db.introduction.findMany({ where: { id: { in: [...new Set(appointments.map((a) => a.introductionId))] } } });
  const appointmentById = new Map(appointments.map((a) => [a.id, a]));
  const introById = new Map(intros.map((i) => [i.id, i]));
  const rejoined = await db.user.findMany({ where: { rejoinedFromId: { not: null } }, select: { id: true, rejoinedFromId: true } });
  const nextOf = new Map(rejoined.map((u) => [u.rejoinedFromId, u.id]));
  const map = new Map<string, NoShowStory[]>();
  for (const side of told) {
    const appointment = appointmentById.get(side.appointmentId);
    const intro = appointment && introById.get(appointment.introductionId);
    if (!appointment || !intro || !side.answeredAt) continue;
    let about = intro.userAId === side.userId ? intro.userBId : intro.userAId;
    for (let next = nextOf.get(about); next; next = nextOf.get(about)) about = next;
    map.set(about, [...(map.get(about) ?? []), { appointmentId: appointment.id, partnerId: side.userId, when: appointment.when, at: side.answeredAt }]);
  }
  return map;
}
