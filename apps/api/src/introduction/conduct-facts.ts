import type { IntroductionWait, NoShowCase, Prisma } from '@prisma/client';
import { caseStage, type LetterFact, type NoShowStory, type SafetyMark, type SafetyMarks } from './conduct-rules';

/** 판정에 쓰는 한 사람의 기록 (무시·노쇼·기다림 설계 9.1) */
export interface Conduct {
  facts: LetterFact[];
  safety: SafetyMarks;
  /** 내가 한 차단만 */
  myBlocks: SafetyMark[];
  cases: NoShowCase[];
  wait: IntroductionWait | null;
}

type FactsDb = Pick<Prisma.TransactionClient, 'introduction' | 'introductionSide' | 'block' | 'report' | 'noShowCase' | 'introductionWait'>;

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
  const introById = new Map(intros.map((i) => [i.id, i]));
  const sideOf = new Map(sides.map((s) => [`${s.introductionId} ${s.userId}`, s]));

  const map = new Map<string, Conduct>(ids.map((id) => [id, { facts: [], safety: { reports: [], blocks: [] }, myBlocks: [], cases: [], wait: null }]));
  for (const mine of mySides) {
    const intro = introById.get(mine.introductionId);
    if (!intro) continue;
    const partnerId = intro.userAId === mine.userId ? intro.userBId : intro.userAId;
    map.get(mine.userId)?.facts.push({ ...intro, partnerId, mine, theirs: sideOf.get(`${intro.id} ${partnerId}`) ?? NO_ANSWER });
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

/** 노쇼로 지금 멈춰 있는가 */
export function noShowPaused(cases: NoShowCase[], now: Date): boolean {
  return cases.some((c) => caseStage(c, now)?.stage === 'paused');
}

/** 상대가 "나오지 않았어요"라고 답한 약속 — 그 답을 받은 사람마다 */
export async function loadNoShowStories(db: Pick<Prisma.TransactionClient, 'appointment' | 'appointmentSide' | 'introduction'>): Promise<Map<string, NoShowStory[]>> {
  const told = await db.appointmentSide.findMany({ where: { attendance: 'noShow' } });
  const appointments = await db.appointment.findMany({ where: { id: { in: [...new Set(told.map((s) => s.appointmentId))] } } });
  const intros = await db.introduction.findMany({ where: { id: { in: [...new Set(appointments.map((a) => a.introductionId))] } } });
  const appointmentById = new Map(appointments.map((a) => [a.id, a]));
  const introById = new Map(intros.map((i) => [i.id, i]));
  const map = new Map<string, NoShowStory[]>();
  for (const side of told) {
    const appointment = appointmentById.get(side.appointmentId);
    const intro = appointment && introById.get(appointment.introductionId);
    if (!appointment || !intro || !side.answeredAt) continue;
    const about = intro.userAId === side.userId ? intro.userBId : intro.userAId;
    map.set(about, [...(map.get(about) ?? []), { appointmentId: appointment.id, partnerId: side.userId, when: appointment.when, at: side.answeredAt }]);
  }
  return map;
}
