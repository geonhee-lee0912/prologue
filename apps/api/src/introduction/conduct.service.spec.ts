import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { GALPI_COPY, MockLlmProvider } from '@prologue/shared';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { GalpiNotifier } from '../galpi/notifier';
import { FakePrisma } from '../galpi/testing/fake-prisma';
import { WikiService } from '../galpi/wiki/wiki.service';
import type { PrismaService } from '../prisma/prisma.service';
import { ConductService } from './conduct.service';
import { IntroductionService } from './introduction.service';
import { her, him, kst, ready, RecordingPush } from './testing/members';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const plus = (d: Date, ms: number) => new Date(d.getTime() + ms);

let warn: MockInstance<Logger['warn']>;
beforeEach(() => {
  warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

function make(db: FakePrisma, open = true) {
  const prisma = db as unknown as PrismaService;
  const push = new RecordingPush();
  const notifier = new GalpiNotifier(prisma, push);
  const conduct = new ConductService(prisma, notifier);
  const config = { get: (key: string) => (key === 'INTRODUCTIONS_OPEN' && open ? 'true' : undefined) } as unknown as ConfigService;
  // 갈피는 늘 고르지 않는다 — 편지가 새로 생기지 않게
  const llm = new MockLlmProvider({ respond: () => '{"pick": null}' });
  return { conduct, push, llm, runs: new IntroductionService(prisma, llm, notifier, new WikiService(prisma), config, conduct) };
}

const said = (db: FakePrisma, userId: string, content: string) => db.galpiMessages.filter((m) => m.userId === userId && m.content === content);
const { slowed, noShowNotice, appealResult, passHelp, waiting } = GALPI_COPY.conduct;

type Side = { sharedAt?: Date | null; answer?: string | null; answeredAt?: Date | null };
let n = 0;
beforeEach(() => { n = 0; });

async function letter(db: FakePrisma, me: string, sentAt: Date, mine: Side, theirs: Side, over: Record<string, unknown> = {}) {
  const other = `other${++n}`;
  db.addUser({ id: other });
  const end = plus(sentAt, 72 * HOUR);
  const intro = await db.introduction.create({ data: { userAId: me, userBId: other, sentAt, expiresAt: end, status: 'expired', closedReason: 'expired', closedAt: end, ...over } });
  await db.introductionSide.create({ data: { introductionId: intro.id, userId: me, ...mine } });
  await db.introductionSide.create({ data: { introductionId: intro.id, userId: other, ...theirs } });
  return { intro, other };
}
const ignored = (db: FakePrisma, me: string, sentAt: Date) =>
  letter(db, me, sentAt, { sharedAt: plus(sentAt, HOUR) }, { sharedAt: plus(sentAt, HOUR), answer: 'accept', answeredAt: plus(sentAt, 2 * HOUR) });
const passed = (db: FakePrisma, me: string, sentAt: Date) =>
  letter(db, me, sentAt, {}, { answer: 'pass', answeredAt: plus(sentAt, HOUR) }, { status: 'passed', closedReason: 'pass', closedAt: plus(sentAt, HOUR) });

/** 상대가 나오지 않았다고 답한 약속 하나 */
async function noShow(db: FakePrisma, me: string, answeredAt: Date) {
  const { intro, other } = await letter(db, me, plus(answeredAt, -9 * DAY), {}, {}, { status: 'connected', closedReason: null, closedAt: null, outcome: 'established', connectedAt: plus(answeredAt, -8 * DAY) });
  const appt = await db.appointment.create({ data: { introductionId: intro.id, proposerId: me, clientId: `c${n}`, when: plus(answeredAt, -DAY), place: '비밀카페', status: 'confirmed' } });
  await db.appointmentSide.create({ data: { appointmentId: appt.id, userId: me, askedAt: answeredAt } });
  await db.appointmentSide.create({ data: { appointmentId: appt.id, userId: other, askedAt: answeredAt, attendance: 'noShow', answeredAt } });
  return { appt, other };
}
/** 지난 화·수요일에 서로 다른 두 사람이 답했다 */
async function twoNoShows(db: FakePrisma, me: string) {
  return [await noShow(db, me, kst(12, 15)), await noShow(db, me, kst(12, 16))];
}

describe('노쇼 안내 (설계 5.1)', () => {
  it('월요일 10시 회차에 한 줄과 알림이 하나 — 소개를 열지 않아도, 같은 회차가 다시 돌아도', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    const stories = await twoNoShows(db, 'a');
    const { runs, push } = make(db, false);
    await runs.runOnce(kst(9));
    expect(said(db, 'a', noShowNotice)).toHaveLength(0);
    await runs.runOnce(kst(10));
    await runs.runOnce(kst(10));
    await runs.runOnce(kst(11));
    expect(said(db, 'a', noShowNotice)).toHaveLength(1);
    expect(push.sent.map((p) => p.body)).toEqual([noShowNotice]);
    expect(db.noShowCases).toHaveLength(1);
    expect(db.noShowCases[0]).toMatchObject({ userId: 'a', noticedAt: kst(10), triggeredAt: kst(12, 16), appointmentIds: stories.map((s) => s.appt.id) });
  });

  it('밤에는 놓지 않고 다음 날 놓는다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    await twoNoShows(db, 'a');
    const { runs } = make(db, false);
    await runs.runOnce(kst(21));
    expect(db.noShowCases).toHaveLength(0);
    await runs.runOnce(kst(10, 22));
    expect(db.noShowCases).toHaveLength(1);
  });

  it('안내 전에 내가 신고한 상대의 답은 세지 않는다 — 받아들여지지 않은 신고는 빼고', async () => {
    for (const [status, count] of [['pending', 0], ['rejected', 1]] as const) {
      const db = new FakePrisma();
      await ready(db, 'a', her());
      const [, second] = await twoNoShows(db, 'a');
      await db.report.create({ data: { reporterId: 'a', targetUserId: second.other, status, createdAt: kst(20, 20) } });
      await make(db, false).runs.runOnce(kst(10));
      expect(db.noShowCases, status).toHaveLength(count);
    }
  });

  it('읽는 중·멈춤에는 새 안내가 없고, 끝난 뒤 하나 생긴다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    await db.noShowCase.create({ data: { userId: 'a', triggeredAt: kst(9, -20), noticedAt: kst(10, -16), appealAt: null } });
    await twoNoShows(db, 'a');
    const { runs } = make(db, false);
    const pauseEnd = plus(kst(10, -16), 33 * DAY); // 12-17 — 이미 끝남
    expect(pauseEnd < kst(10)).toBe(true);
    db.noShowCases[0].noticedAt = kst(10, 14); // 17일부터 30일 멈춤
    await runs.runOnce(kst(10));
    expect(db.noShowCases).toHaveLength(1);
    await runs.runOnce(plus(kst(10, 17), 30 * DAY));
    expect(db.noShowCases).toHaveLength(2);
  });

  it('탈퇴·정지한 사람에게는 놓지 않는다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her({ status: 'suspended' }));
    await twoNoShows(db, 'a');
    await make(db, false).runs.runOnce(kst(10));
    expect(db.noShowCases).toHaveLength(0);
  });
});

describe('편지가 준다는 말 (설계 4.3)', () => {
  it('월요일 10시에 한 번 — 어느 연결 때문인지 말하지 않고 잠금 화면에도 띄우지 않는다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    await ignored(db, 'a', kst(12, 14));
    await ignored(db, 'a', kst(12, 15));
    const { runs, push } = make(db, false);
    await runs.runOnce(kst(9));
    expect(said(db, 'a', slowed)).toHaveLength(0);
    for (const at of [kst(10), kst(11), kst(10, 22)]) await runs.runOnce(at);
    expect(said(db, 'a', slowed)).toHaveLength(1);
    expect(push.sent).toHaveLength(0);
  });
});

describe('기다린 날 (설계 6.2)', () => {
  const days = (db: FakePrisma) => db.introductionWaits.find((w) => w.userId === 'a')?.days ?? 0;

  it('받을 수 있던 날만 하루에 한 번 — 10시 뒤 회차에', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    const { runs } = make(db);
    await runs.runOnce(kst(9));
    expect(days(db)).toBe(0);
    for (const at of [kst(10), kst(11), kst(23)]) await runs.runOnce(at);
    expect(days(db)).toBe(1);
    await runs.runOnce(kst(22, 22));
    expect(days(db)).toBe(2);
  });

  it.each([
    ['소개가 닫힘', async () => undefined, false],
    ['쉬는 중', async (db: FakePrisma) => { db.users[0].introductionsPaused = true; }, true],
    ['상대 답을 기다리는 편지', async (db: FakePrisma) => letter(db, 'a', kst(9, 20), { answer: 'accept' }, {}, { status: 'open', closedReason: null, closedAt: null }), true],
    ['상한이 참', async (db: FakePrisma) => letter(db, 'a', kst(8), {}, {}, { status: 'passed', closedReason: 'pass', closedAt: kst(9) }), true],
    ['노쇼 멈춤', async (db: FakePrisma) => db.noShowCase.create({ data: { userId: 'a', triggeredAt: kst(9, 10), noticedAt: kst(10, 14) } }), true],
  ])('%s이면 세지 않는다', async (_, setup, open) => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    await setup(db);
    await make(db, open).runs.runOnce(kst(10));
    expect(days(db)).toBe(0);
  });

  it('받은 편지가 닫히면 0부터, 상대가 답하지 않아 닫혔으면 이어서 센다', async () => {
    for (const [mine, expected] of [[{}, 1], [{ sharedAt: kst(9, 15) }, 8]] as const) {
      const db = new FakePrisma();
      await ready(db, 'a', her());
      await db.introductionWait.create({ data: { userId: 'a', days: 7, countedOn: '2026-12-14' } });
      await letter(db, 'a', kst(12, 14), mine, {});
      await make(db).runs.runOnce(kst(10));
      expect(days(db)).toBe(expected);
    }
  });
});

describe('기다림·다듬기 카드 (설계 6.2·6.4·6.5)', () => {
  const cards = (db: FakePrisma, type: string) => db.galpiMessages.filter((m) => m.userId === 'a' && (m.quickReply as { type?: string } | null)?.type === type);

  it('열흘이 차면 기다림 카드, 스무 날에 다시 — 알림과 함께', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    const { runs, push } = make(db);
    const seen: number[] = [];
    for (let day = 0; day < 21; day++) {
      await runs.runOnce(plus(kst(10), day * DAY));
      seen.push(cards(db, 'waiting_note').length);
    }
    expect([seen[8], seen[9], seen[18], seen[19], seen[20]]).toEqual([0, 1, 1, 2, 2]);
    expect(said(db, 'a', waiting)).toHaveLength(2);
    expect(push.sent).toHaveLength(2);
    expect(db.introductionWaits[0]).toMatchObject({ noteDays: 20, longSince: plus(kst(10), 9 * DAY) });
  });

  it('열흘이 찬 회차에 편지가 갔으면 아직 못 찾았다고 말하지 않는다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    const { runs, push } = make(db);
    await db.introductionWait.create({ data: { userId: 'a', days: 9, countedOn: '2026-12-20' } });
    const match = vi.spyOn(runs, 'match').mockImplementation(async (at) => {
      await letter(db, 'a', at, {}, {}, { status: 'open', closedReason: null, closedAt: null });
      return 1;
    });
    await runs.runOnce(kst(10));
    expect(match).toHaveBeenCalled();
    expect(db.introductionWaits[0].days).toBe(10);
    expect(cards(db, 'waiting_note')).toHaveLength(0);
    expect(push.sent).toHaveLength(0);
  });

  it('연속 3번 넘겨지면 다듬기 카드 한 번 — 4번째에는 다시 묻지 않고, 새 흐름이면 다시 묻는다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    await passed(db, 'a', kst(12, 1));
    await passed(db, 'a', kst(12, 2));
    const { runs, push } = make(db);
    await runs.runOnce(kst(10, 3));
    expect(cards(db, 'pass_help')).toHaveLength(0);
    await passed(db, 'a', kst(12, 3));
    await runs.runOnce(kst(14, 3));
    await passed(db, 'a', kst(12, 4));
    await runs.runOnce(kst(14, 4));
    await runs.runOnce(kst(14, 5));
    expect(said(db, 'a', passHelp)).toHaveLength(1);
    expect(push.sent).toHaveLength(0);
    await letter(db, 'a', kst(12, 6), {}, { sharedAt: kst(13, 6) });
    for (const day of [10, 11, 12]) await passed(db, 'a', kst(12, day));
    await runs.runOnce(kst(14, 12));
    expect(cards(db, 'pass_help')).toHaveLength(2);
  });

  it('하루에 하나 — 편지 줄임, 다듬기, 기다림 순으로 미룬다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her({ membershipType: 'plus' }));
    await ignored(db, 'a', kst(12, 1));
    await ignored(db, 'a', kst(12, 12)); // 15일 닫힘 → 21일부터
    for (const day of [16, 17, 18]) await passed(db, 'a', kst(12, day));
    await db.introductionWait.create({ data: { userId: 'a', days: 9, sinceAt: kst(12, 18), countedOn: '2026-12-20' } });
    const { runs } = make(db);
    const count = () => [slowed, passHelp, waiting].map((line) => said(db, 'a', line).length);
    await runs.runOnce(kst(10));
    await runs.runOnce(kst(11));
    expect(count()).toEqual([1, 0, 0]);
    await runs.runOnce(kst(10, 22));
    expect(count()).toEqual([1, 1, 0]);
    await runs.runOnce(kst(10, 23));
    expect(count()).toEqual([1, 1, 1]);
  });

  it('노쇼 안내가 먼저고, 안내 중·읽는 중·멈춤에는 다듬기와 기다림이 없다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    await twoNoShows(db, 'a');
    for (const day of [18, 19, 20]) await passed(db, 'a', kst(12, day));
    const { runs } = make(db);
    for (const day of [21, 22, 25]) await runs.runOnce(kst(10, day));
    expect(said(db, 'a', noShowNotice)).toHaveLength(1);
    expect(said(db, 'a', passHelp)).toHaveLength(0);
  });

  it('안전 안내를 한 지 하루가 안 됐으면 다듬기·기다림은 다음으로 미룬다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    for (const day of [18, 19, 20]) await passed(db, 'a', kst(12, day));
    await db.galpiMessage.create({ data: { userId: 'a', sender: 'galpi', content: '안전 안내', safety: true, createdAt: kst(8) } });
    const { runs } = make(db);
    await runs.runOnce(kst(10));
    expect(said(db, 'a', passHelp)).toHaveLength(0);
    await runs.runOnce(kst(10, 22));
    expect(said(db, 'a', passHelp)).toHaveLength(1);
  });
});

describe('소명 결과와 실패', () => {
  it('결과는 같은 날 다른 말이 있어도 한 번 알린다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    await db.noShowCase.create({ data: { userId: 'a', triggeredAt: kst(9, 13), noticedAt: kst(10, 14), appealAt: kst(9, 15), decision: 'accepted', decidedAt: kst(9) } });
    await db.introductionWait.create({ data: { userId: 'a', lastNoticeOn: '2026-12-21' } });
    const { runs, push } = make(db, false);
    await runs.runOnce(kst(10));
    await runs.runOnce(kst(11));
    expect(said(db, 'a', appealResult)).toHaveLength(1);
    expect(push.sent.map((p) => p.body)).toEqual([appealResult]);
  });

  it('기록을 읽다 실패해도 그 회차의 짝 찾기는 돈다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    await ready(db, 'b', him());
    const { runs, conduct, llm } = make(db);
    vi.spyOn(conduct, 'runHourly').mockRejectedValue(new Error('느림'));
    await runs.runOnce(kst(10));
    expect(llm.calls.length).toBeGreaterThan(0);
    expect(warn).toHaveBeenCalled();
  });

  it('한 사람이 실패해도 다른 사람의 말과 짝 찾기는 돈다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    await ready(db, 'b', him());
    await twoNoShows(db, 'a');
    await twoNoShows(db, 'b');
    const real = db.noShowCase.create;
    db.noShowCase.create = async (args) => {
      if (args.data.userId === 'a') throw new Error('끊김');
      return real(args);
    };
    const { runs, llm } = make(db);
    await runs.runOnce(kst(10));
    expect(said(db, 'b', noShowNotice)).toHaveLength(1);
    expect(llm.calls.length).toBeGreaterThan(0);
    expect(warn).toHaveBeenCalled();
  });
});

describe('내 소개 상태 (설계 9.3)', () => {
  it('기록이 없으면 아무 일 없음', async () => {
    const db = new FakePrisma();
    db.addUser({ id: 'a' });
    expect(await make(db).conduct.standing('a', kst(10))).toEqual({ slowedUntil: null, noShow: null, leadWithStory: false });
  });

  it('편지가 준 끝 날짜는 말을 놓은 뒤에만 보인다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her({ leadWithStory: true }));
    await ignored(db, 'a', kst(12, 14));
    await ignored(db, 'a', kst(12, 15));
    const { conduct, runs } = make(db, false);
    expect(await conduct.standing('a', kst(9))).toMatchObject({ slowedUntil: null, leadWithStory: true });
    await runs.runOnce(kst(10));
    expect((await conduct.standing('a', kst(11))).slowedUntil).toBe(plus(kst(0), 30 * DAY).toISOString());
  });

  it('안전 안내로 미뤄진 사이에 신고하면 편지가 줄지 않는다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    const { other } = await ignored(db, 'a', kst(12, 14));
    await ignored(db, 'a', kst(12, 15));
    await db.galpiMessage.create({ data: { userId: 'a', sender: 'galpi', content: '안전 안내', safety: true, createdAt: kst(23, 20) } });
    const { conduct, runs } = make(db, false);
    await runs.runOnce(kst(10));
    await db.report.create({ data: { reporterId: 'a', targetUserId: other, status: 'pending', createdAt: kst(15) } });
    await runs.runOnce(kst(10, 22));
    expect(said(db, 'a', slowed)).toHaveLength(0);
    expect((await conduct.standing('a', kst(11, 22))).slowedUntil).toBeNull();
  });

  it('상대가 정지됐거나 기한 전에 탈퇴했으면 그 일로 줄지 않는다', async () => {
    for (const gone of [{ status: 'suspended' }, { status: 'withdrawn', withdrawnAt: kst(12, 16) }]) {
      const db = new FakePrisma();
      await ready(db, 'a', her());
      const { other } = await ignored(db, 'a', kst(12, 14));
      await ignored(db, 'a', kst(12, 15));
      Object.assign(db.users.find((u) => u.id === other)!, gone);
      await make(db, false).runs.runOnce(kst(10));
      expect(said(db, 'a', slowed)).toHaveLength(0);
    }
  });

  it('다시 줄어드는 월요일에도 새 말을 놓기 전까지 앞 기간의 끝 날짜를 보인다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    for (const day of [14, 15, 19]) await ignored(db, 'a', kst(12, day));
    const { conduct, runs } = make(db, false);
    await runs.runOnce(kst(10));
    const next = plus(kst(9), 7 * DAY);
    expect((await conduct.standing('a', next)).slowedUntil).toBe(plus(kst(0), 30 * DAY).toISOString());
    await runs.runOnce(plus(kst(10), 7 * DAY));
    expect((await conduct.standing('a', plus(kst(11), 7 * DAY))).slowedUntil).toBe(plus(kst(0), 37 * DAY).toISOString());
  });

  it('근거·때·횟수·메모·사정 글은 나가지 않는다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    const [one] = await twoNoShows(db, 'a');
    const { conduct, runs } = make(db, false);
    await runs.runOnce(kst(10));
    Object.assign(db.noShowCases[0], { memo: '비밀메모', appealText: '사정 글' });
    const standing = await conduct.standing('a', kst(11));
    expect(standing.noShow).toEqual({ stage: 'notice', pauseFrom: plus(kst(10), 3 * DAY).toISOString() });
    const json = JSON.stringify(standing);
    for (const secret of [one.appt.id, one.other, '비밀', '사정 글', db.noShowCases[0].id as string, kst(12, 16).toISOString()]) expect(json).not.toContain(secret);
  });
});
