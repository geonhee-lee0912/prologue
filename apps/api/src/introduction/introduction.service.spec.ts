import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { GALPI_COPY, type LlmCompletionRequest, MEETING_COPY, MockLlmProvider, type PushMessage, type PushProvider, type PushSendResult } from '@prologue/shared';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { openThread } from '../galpi/agent/thread';
import { galpiMockRespond } from '../galpi/mock-responder';
import { GalpiNotifier } from '../galpi/notifier';
import { FakePrisma, type FakeUserInput } from '../galpi/testing/fake-prisma';
import { WikiService } from '../galpi/wiki/wiki.service';
import { IntroductionService } from './introduction.service';

/** 한국 시간 2026-12-(day) h시 */
const kst = (h: number, day = 21, m = 0) => new Date(Date.UTC(2026, 11, day, h - 9, m));
const NOW = kst(14);
const HOUR = 3_600_000;

let warn: MockInstance<Logger['warn']>;
beforeEach(() => {
  warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

class RecordingPush implements PushProvider {
  readonly sent: PushMessage[] = [];
  async send(message: PushMessage): Promise<PushSendResult> {
    this.sent.push(message);
    return { id: 'p', status: 'ok' };
  }
}

interface ReadyOptions extends Partial<FakeUserInput> {
  readyAt?: Date;
  known?: boolean;
  introReady?: boolean;
  photo?: 'approved' | 'rejected' | 'none';
}

async function ready(db: FakePrisma, id: string, opts: ReadyOptions = {}) {
  const { readyAt = kst(9, 10), known = true, introReady = true, photo = 'approved', ...user } = opts;
  db.addUser({ id, displayName: `실명${id}`, meetingAreas: ['서울'], ...user });
  await db.galpiState.create({ data: { userId: id, firstMeetingAt: kst(9, 1), knownAt: known ? readyAt : null } });
  if (introReady) {
    await db.galpiMessage.create({ data: { userId: id, sender: 'galpi', content: '소개 준비', quickReply: { type: 'intro_ready' }, createdAt: readyAt } });
  }
  if (photo !== 'none') await db.photo.create({ data: { userId: id, isMain: true, storageKey: `k/${id}`, reviewStatus: photo } });
  await db.wikiClaim.create({ data: { userId: id, page: 'now', text: "요즘 주말마다 걷는다" } });
  await db.pushToken.upsert({ where: { userId: id }, create: { userId: id, token: `tok-${id}` }, update: {} });
}

const her = (over: ReadyOptions = {}): ReadyOptions => ({ gender: 'female', targetGender: 'male', ...over });
const him = (over: ReadyOptions = {}): ReadyOptions => ({ gender: 'male', targetGender: 'female', ...over });

function make(db: FakePrisma, opts: { open?: boolean; llm?: MockLlmProvider } = {}) {
  const prisma = db as unknown as PrismaService;
  const llm = opts.llm ?? new MockLlmProvider({ respond: galpiMockRespond });
  const push = new RecordingPush();
  const config = { get: (key: string) => (key === 'INTRODUCTIONS_OPEN' && opts.open !== false ? 'true' : undefined) } as unknown as ConfigService;
  const service = new IntroductionService(prisma, llm, new GalpiNotifier(prisma, push), new WikiService(prisma), config);
  return { service, llm, push };
}

const letterLines = (db: FakePrisma, userId: string) => db.galpiMessages.filter((m) => m.userId === userId && m.kind === 'letter');

describe('짝 찾기', () => {
  it('맞는 두 사람에게 같은 순간 편지 한 통씩과 갈피 줄이 간다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    await ready(db, 'b', him());
    const { service, push } = make(db);
    expect(await service.runOnce(NOW)).toBe(1);
    expect(db.introductions).toHaveLength(1);
    const intro = db.introductions[0];
    expect(intro).toMatchObject({ status: 'open', sentAt: NOW, expiresAt: new Date(NOW.getTime() + 72 * HOUR) });
    expect([intro.userAId, intro.userBId].sort()).toEqual(['a', 'b']);
    expect(db.introductionSides.map((s) => s.userId).sort()).toEqual(['a', 'b']);
    for (const side of db.introductionSides) {
      expect(side.why).toBeTruthy();
      expect(side.stories[0]).toMatchObject({ state: 'suggested' });
    }
    for (const id of ['a', 'b']) {
      expect(letterLines(db, id)).toHaveLength(1);
      expect(letterLines(db, id)[0].introductionId).toBe(intro.id);
      expect(db.galpiMessages.some((m) => m.userId === id && m.content === GALPI_COPY.letter.arrived)).toBe(true);
    }
    expect(push.sent.map((p) => p.to).sort()).toEqual(['tok-a', 'tok-b']);
    expect(db.matchJudgements).toHaveLength(1);
    expect(db.matchJudgements[0]).toMatchObject({ result: 'sent', introductionId: intro.id });
  });

  it('소개가 닫혀 있으면 편지를 만들지 않는다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    await ready(db, 'b', him());
    const { service, llm } = make(db, { open: false });
    expect(await service.runOnce(NOW)).toBe(0);
    expect(db.introductions).toHaveLength(0);
    expect(llm.calls).toHaveLength(0);
  });

  it('갈피가 보내지 않음이면 편지가 없고 판단 기록만 남는다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    await ready(db, 'b', him());
    const { service } = make(db, { llm: new MockLlmProvider({ responses: ['{"pick": null}', '{"pick": null}'] }) });
    expect(await service.runOnce(NOW)).toBe(0);
    expect(db.introductions).toHaveLength(0);
    expect(db.matchJudgements.map((j) => j.result)).toEqual(['none', 'none']);
  });

  it('갈피 부르기가 실패하면 판단 기록을 남기지 않고, 다음 회차에 다시 판단한다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    await ready(db, 'b', him());
    const { service: broken } = make(db, { llm: new MockLlmProvider({ responses: ['x', 'y', 'x', 'y'] }) });
    expect(await broken.runOnce(NOW)).toBe(0);
    expect(db.matchJudgements).toHaveLength(0);
    const { service } = make(db);
    expect(await service.runOnce(new Date(NOW.getTime() + HOUR))).toBe(1);
  });

  it('같은 회차에서 한 사람은 한 쌍에만 들어간다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her({ readyAt: kst(9, 5) }));
    await ready(db, 'b', him({ readyAt: kst(9, 6) }));
    await ready(db, 'c', him({ readyAt: kst(9, 7) }));
    const { service } = make(db);
    expect(await service.runOnce(NOW)).toBe(1);
    const paired = [db.introductions[0].userAId, db.introductions[0].userBId].sort();
    expect(paired).toEqual(['a', 'b']);
  });

  it('오래 기다린 사람부터 짝을 찾는다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her({ readyAt: kst(9, 9) }));
    await ready(db, 'z', her({ readyAt: kst(9, 2) }));
    await ready(db, 'b', him({ readyAt: kst(9, 8) }));
    const { service, llm } = make(db);
    await service.runOnce(NOW);
    expect(llm.calls[0].userId).toBe('z');
    expect([db.introductions[0].userAId, db.introductions[0].userBId].sort()).toEqual(['b', 'z']);
  });

  it('지난 편지를 받은 때부터 기다린 시간을 센다 — 준비가 빨라도 최근에 받았으면 뒤로', async () => {
    const db = new FakePrisma();
    await ready(db, 'early', her({ readyAt: kst(9, 1), membershipType: 'plus' }));
    await ready(db, 'late', her({ readyAt: kst(9, 9) }));
    await ready(db, 'b', him({ readyAt: kst(9, 10) }));
    await ready(db, 'x', him());
    // early 는 지난주(12-15)에 편지를 받고 닫혔다
    const old = await db.introduction.create({ data: { userAId: 'early', userBId: 'x', status: 'expired', sentAt: kst(10, 15), expiresAt: kst(10, 18) } });
    await db.introductionSide.create({ data: { introductionId: old.id, userId: 'early' } });
    await db.introductionSide.create({ data: { introductionId: old.id, userId: 'x' } });
    const { service, llm } = make(db);
    await service.runOnce(NOW);
    expect(llm.calls[0].userId).toBe('late');
  });

  it('오늘 보내지 않음으로 판단받았으면 새 후보가 없는 한 다시 부르지 않는다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her({ readyAt: kst(9, 5) }));
    await ready(db, 'b', him({ readyAt: kst(9, 6) }));
    const llm = new MockLlmProvider({ responses: ['{"pick": null}', '{"pick": null}', '{"pick": null}', '{"pick": null}'] });
    const { service } = make(db, { llm });
    await service.runOnce(kst(10));
    expect(llm.calls).toHaveLength(2);
    await service.runOnce(kst(11));
    expect(llm.calls).toHaveLength(2);
    await ready(db, 'c', him({ readyAt: kst(10, 21, 30) }));
    llm.calls.length = 0;
    await service.runOnce(kst(12));
    // a 는 새 후보 c 가 생겨 다시, b 는 그대로 건너뛰고, c 는 처음
    expect(llm.calls.map((c) => c.userId).sort()).toEqual(['a', 'c']);
  });

  it('다시 판단할 때는 새로 온 후보를 먼저 보여 준다 — 맞는 사람이 다섯을 넘어도', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her({ readyAt: kst(9, 1) }));
    for (let i = 1; i <= 6; i++) await ready(db, `old${i}`, him({ readyAt: kst(9, 2), birthYear: 1990 }));
    const llm = new MockLlmProvider({ respond: () => '{"pick": null}' });
    const { service } = make(db, { llm });
    await service.runOnce(kst(10));
    await ready(db, 'new', him({ readyAt: kst(10, 21, 30), birthYear: 1980 }));
    llm.calls.length = 0;
    await service.runOnce(kst(12));
    const toA = llm.calls.find((c) => c.userId === 'a')!;
    expect(toA.messages.map((m) => m.content).join('\n')).toContain('나이 46');
  });

  it('갈피에게 보내는 기록은 장마다 최근 것 — 한 장이 많아도 다른 장이 빠지지 않는다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    await ready(db, 'b', him());
    await db.wikiClaim.create({ data: { userId: 'a', page: 'now', text: '퇴근하면 수영을 간다' } });
    for (let i = 0; i < 45; i++) await db.wikiClaim.create({ data: { userId: 'a', page: 'met', text: `만난 뒤 이야기 ${i}` } });
    const { service, llm } = make(db);
    await service.runOnce(NOW);
    const sent = llm.calls.flatMap((c) => c.messages.map((m) => m.content)).join('\n');
    // '요즘의 나' 장의 문장이 뒤 장에 밀려 빠지지 않는다
    expect(sent).toContain('퇴근하면 수영을 간다');
    expect(sent).toContain('만난 뒤 이야기 44');
    expect(sent).not.toContain('만난 뒤 이야기 0 ');
  });

  it('갈피가 판단하는 사이 차단하거나 소개를 쉬면 편지를 보내지 않는다', async () => {
    for (const change of ['block', 'pause'] as const) {
      const db = new FakePrisma();
      await ready(db, 'a', her());
      await ready(db, 'b', him());
      const llm = new MockLlmProvider({
        respond: (request) => {
          // 두 사람 다 판단받을 수 있다 — 차단은 한 번만 만든다
          if (change === 'block') { if (!db.blocks.length) void db.block.create({ data: { blockerId: 'b', blockedId: 'a' } }); }
          else db.users.find((u) => u.id === 'b')!.introductionsPaused = true;
          return galpiMockRespond(request);
        },
      });
      const { service, push } = make(db, { llm });
      expect(await service.runOnce(NOW), change).toBe(0);
      expect(db.introductions, change).toHaveLength(0);
      expect(push.sent, change).toHaveLength(0);
    }
  });

  it('편지 보낸 시각은 분 단위로 맞춘다 — 매시 회차가 몇 ms 이르게 돌아도 알림이 한 시간 밀리지 않게', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    await ready(db, 'b', him());
    const { service } = make(db);
    await service.runOnce(new Date(NOW.getTime() + 5 * 60_000 + 37));
    expect(db.introductions[0].sentAt).toEqual(new Date(NOW.getTime() + 5 * 60_000));
    // 48시간 뒤 회차가 sentAt 보다 3ms 이르게 시작해도(:05:00.034) 24시간 알림이 간다
    await service.runOnce(new Date(NOW.getTime() + 48 * HOUR + 5 * 60_000 + 34));
    expect(db.galpiMessages.filter((m) => m.content === GALPI_COPY.letter.reminder24)).toHaveLength(2);
  });

  it('알게 됨·준비 끝·본인인증·대표 사진·소개 쉬기 중 하나라도 아니면 받지 않는다', async () => {
    const cases: ReadyOptions[] = [
      { known: false },
      { introReady: false },
      { identityVerified: false },
      { photo: 'none' },
      { photo: 'rejected' },
      { introductionsPaused: true },
      { status: 'suspended' },
      { meetingAreas: [] },
      // AI 동의(민감정보)를 거둔 사람은 서고를 갈피에게 보내지 않는다 — 기준으로도 후보로도
      { consents: [{ consentType: 'sensitive_info', agreed: true, agreedAt: kst(9, 1) }, { consentType: 'sensitive_info', agreed: false, agreedAt: kst(9, 2) }] },
    ];
    for (const bad of cases) {
      const db = new FakePrisma();
      await ready(db, 'a', her());
      await ready(db, 'b', him(bad));
      const { service } = make(db);
      expect(await service.runOnce(NOW), JSON.stringify(bad)).toBe(0);
    }
  });

  it('아직 답하지 않은 편지가 있으면 받지 않고, 수락하고 기다리는 편지는 막지 않는다', async () => {
    for (const answer of [null, 'accept'] as const) {
      const db = new FakePrisma();
      await ready(db, 'a', her({ membershipType: 'plus' }));
      await ready(db, 'b', him({ membershipType: 'plus' }));
      await ready(db, 'x', him({ membershipType: 'plus' }));
      // a 와 x 의 열린 편지 (어제)
      const old = await db.introduction.create({ data: { userAId: 'a', userBId: 'x', sentAt: kst(14, 20), expiresAt: kst(14, 23) } });
      await db.introductionSide.create({ data: { introductionId: old.id, userId: 'a', answer } });
      await db.introductionSide.create({ data: { introductionId: old.id, userId: 'x', answer: 'accept' } });
      const { service } = make(db);
      expect(await service.runOnce(NOW), String(answer)).toBe(answer === null ? 0 : 1);
    }
  });

  it('하루 한 통 — 오늘 받은 사람은 다시 받지 않는다', async () => {
    const db = new FakePrisma();
    await ready(db, 'a', her({ membershipType: 'plus' }));
    await ready(db, 'b', him({ membershipType: 'plus' }));
    await ready(db, 'c', him({ membershipType: 'plus' }));
    const { service } = make(db);
    expect(await service.runOnce(kst(10))).toBe(1);
    // a 가 바로 수락해도 오늘은 c 와 짝이 되지 않는다
    db.introductionSides.find((s) => s.userId === 'a')!.answer = 'accept';
    expect(await service.runOnce(kst(11))).toBe(0);
  });

  it('LLM 에 간 글에 실명·사용자 ID 가 없다', async () => {
    const db = new FakePrisma();
    await ready(db, 'user-aaaa', her());
    await ready(db, 'user-bbbb', him());
    const { service, llm } = make(db);
    await service.runOnce(NOW);
    const sent = llm.calls.flatMap((c: LlmCompletionRequest) => c.messages.map((m) => m.content)).join('\n');
    expect(sent).not.toContain('실명');
    expect(sent).not.toMatch(/user-aaaa|user-bbbb/);
  });
});

describe('만료와 알림', () => {
  async function openLetter(db: FakePrisma, sentAt: Date, answers: { a?: string | null; b?: string | null } = {}) {
    await ready(db, 'a', her());
    await ready(db, 'b', him());
    const intro = await db.introduction.create({ data: { userAId: 'a', userBId: 'b', sentAt, expiresAt: new Date(sentAt.getTime() + 72 * HOUR) } });
    await db.introductionSide.create({ data: { introductionId: intro.id, userId: 'a', why: '이유', stories: [{ id: 's1', text: '이야기', state: 'approved' }], answer: answers.a ?? null } });
    await db.introductionSide.create({ data: { introductionId: intro.id, userId: 'b', why: '이유', answer: answers.b ?? null } });
    return intro;
  }

  it('72시간이 지나면 닫고 양쪽에 알리며, 소개 이유와 이야기 글을 지운다', async () => {
    const db = new FakePrisma();
    const intro = await openLetter(db, kst(13, 18));
    const { service } = make(db, { open: false });
    await service.runOnce(kst(13, 21));
    expect(db.introductions[0]).toMatchObject({ id: intro.id, status: 'expired', closedReason: 'expired' });
    for (const side of db.introductionSides) expect(side).toMatchObject({ why: null, offPreference: null, stories: [] });
    for (const id of ['a', 'b']) expect(db.galpiMessages.some((m) => m.userId === id && m.content === GALPI_COPY.letter.expired)).toBe(true);
  });

  it('할 일을 한 사람에게는 상대가 답하지 못한 채 닫혔다고, 답하지 않은 사람에게는 지금 말로 (무시·노쇼·기다림 설계 6.1)', async () => {
    const said = (db: FakePrisma, id: string) => db.galpiMessages.filter((m) => m.userId === id).at(-1)?.content;
    const shared = new FakePrisma();
    await openLetter(shared, kst(13, 18));
    shared.introductionSides[0].sharedAt = kst(14, 18);
    await make(shared, { open: false }).service.runOnce(kst(13, 21));
    expect([said(shared, 'a'), said(shared, 'b')]).toEqual([GALPI_COPY.letter.partnerSilent, GALPI_COPY.letter.expired]);
    const accepted = new FakePrisma();
    await openLetter(accepted, kst(13, 18), { b: 'accept' });
    await make(accepted, { open: false }).service.runOnce(kst(13, 21));
    expect([said(accepted, 'a'), said(accepted, 'b')]).toEqual([GALPI_COPY.letter.expired, GALPI_COPY.letter.partnerSilent]);
  });

  it.each([
    ['차단', (db: FakePrisma) => db.block.create({ data: { blockerId: 'b', blockedId: 'a' } })],
    ['탈퇴', (db: FakePrisma) => db.user.update({ where: { id: 'b' }, data: { status: 'withdrawn' } })],
    ['정지', (db: FakePrisma) => db.user.update({ where: { id: 'a' }, data: { status: 'suspended' } })],
  ])('%s으로 끊긴 편지는 회차에 조용히 닫는다 — 글을 지우고, 갈피 줄·만료 알림은 보내지 않는다', async (_, cut) => {
    const db = new FakePrisma();
    const intro = await openLetter(db, kst(16, 18)); // 23시간 남음 — 끊기지 않았으면 알림이 간다
    await cut(db);
    const before = db.galpiMessages.length;
    const { service } = make(db, { open: false });
    await service.runOnce(kst(17, 20));
    expect(db.introductions[0]).toMatchObject({ id: intro.id, status: 'expired', closedAt: kst(17, 20), closedReason: 'cutoff' });
    for (const side of db.introductionSides) expect(side).toMatchObject({ why: null, offPreference: null, stories: [] });
    expect(db.galpiMessages).toHaveLength(before);
  });

  it('연결된 편지도 차단되면 닫는다', async () => {
    const db = new FakePrisma();
    const intro = await openLetter(db, kst(13, 21), { a: 'accept', b: 'accept' });
    await db.introduction.update({ where: { id: intro.id }, data: { status: 'connected' } });
    await db.block.create({ data: { blockerId: 'a', blockedId: 'b' } });
    const { service } = make(db, { open: false });
    await service.runOnce(kst(14, 21));
    expect(db.introductions[0]).toMatchObject({ status: 'expired', closedReason: 'cutoff' });
  });

  it('만료 24·12시간 전 알림은 답하지 않은 쪽에만 한 번씩', async () => {
    const db = new FakePrisma();
    await openLetter(db, kst(14, 18), { b: 'accept' });
    const { service } = make(db, { open: false });
    const remindersOf = (id: string, text: string) => db.galpiMessages.filter((m) => m.userId === id && m.content === text).length;
    await service.runOnce(kst(14, 19)); // 48시간 남음
    expect(remindersOf('a', GALPI_COPY.letter.reminder24)).toBe(0);
    await service.runOnce(kst(15, 20)); // 23시간 남음
    await service.runOnce(kst(16, 20));
    expect(remindersOf('a', GALPI_COPY.letter.reminder24)).toBe(1);
    await service.runOnce(kst(3, 21)); // 11시간 남음
    await service.runOnce(kst(4, 21));
    expect(remindersOf('a', GALPI_COPY.letter.reminder12)).toBe(1);
    expect(remindersOf('b', GALPI_COPY.letter.reminder24) + remindersOf('b', GALPI_COPY.letter.reminder12)).toBe(0);
  });
});

describe('대화 기한 판정 (사람과의 대화 설계 5장)', () => {
  async function connected(db: FakePrisma, connectedAt: Date, over: Record<string, unknown> = {}) {
    await ready(db, 'a', her());
    await ready(db, 'b', him());
    return db.introduction.create({
      data: { userAId: 'a', userBId: 'b', sentAt: connectedAt, expiresAt: new Date(connectedAt.getTime() + 72 * HOUR), status: 'connected', connectedAt, ...over },
    });
  }

  it('아무도 인사하지 않고 48시간이면 기한 시각으로 남긴다 — 소개를 열지 않아도', async () => {
    const db = new FakePrisma();
    const start = kst(13, 10);
    await connected(db, start);
    const before = db.galpiMessages.length;
    const { service, push } = make(db, { open: false });
    await service.runOnce(new Date(start.getTime() + 50 * HOUR));
    expect(db.introductions[0]).toMatchObject({ outcome: 'noGreeting', outcomeAt: new Date(start.getTime() + 48 * HOUR) });
    expect(db.galpiMessages.length).toBe(before);
    expect(push.sent).toEqual([]);
  });

  it('첫 메시지만 있고 48시간이면 답 없음', async () => {
    const db = new FakePrisma();
    const start = kst(13, 10);
    const first = new Date(start.getTime() + 2 * HOUR);
    await connected(db, start, { firstMessageAt: first, firstMessageBy: 'a' });
    const { service } = make(db, { open: false });
    await service.runOnce(new Date(first.getTime() + 47 * HOUR));
    expect(db.introductions[0].outcome).toBeNull();
    await service.runOnce(new Date(first.getTime() + 48 * HOUR));
    expect(db.introductions[0]).toMatchObject({ outcome: 'noReply', outcomeAt: new Date(first.getTime() + 48 * HOUR) });
  });

  it('결과가 나기 전에 차단으로 닫힌 대화는 따로 검토로 남긴다 — 기한이 이미 지났으면 그 결과로 (Codex 12-21)', async () => {
    const db = new FakePrisma();
    const start = kst(13, 10);
    await connected(db, start);
    await db.block.create({ data: { blockerId: 'a', blockedId: 'b' } });
    const { service } = make(db, { open: false });
    const at = new Date(start.getTime() + 5 * HOUR);
    await service.runOnce(at);
    expect(db.introductions[0]).toMatchObject({ status: 'expired', closedReason: 'cutoff', outcome: 'review', outcomeAt: at });

    const late = new FakePrisma();
    await connected(late, start);
    await late.block.create({ data: { blockerId: 'a', blockedId: 'b' } });
    await make(late, { open: false }).service.runOnce(new Date(start.getTime() + 50 * HOUR));
    expect(late.introductions[0]).toMatchObject({ status: 'expired', outcome: 'noGreeting', outcomeAt: new Date(start.getTime() + 48 * HOUR) });
  });

  it('차단으로 닫히면 앞으로의 약속도 취소한다 — 지난 약속은 그대로, 안내 줄은 없다', async () => {
    const db = new FakePrisma();
    const start = kst(13, 10);
    const intro = await connected(db, start, { outcome: 'established', outcomeAt: start });
    const mk = (clientId: string, when: Date, status: string) =>
      db.appointment.create({ data: { introductionId: intro.id, proposerId: 'a', clientId, when, place: '카페', status } });
    await mk('past', new Date(start.getTime() + HOUR), 'confirmed');
    await mk('future', new Date(start.getTime() + 30 * HOUR), 'confirmed');
    await mk('open', new Date(start.getTime() + 40 * HOUR), 'pending');
    await db.block.create({ data: { blockerId: 'a', blockedId: 'b' } });
    await make(db, { open: false }).service.runOnce(new Date(start.getTime() + 5 * HOUR));
    expect(db.appointments.map((a) => `${a.clientId}:${a.status}`)).toEqual(['past:confirmed', 'future:cancelled', 'open:cancelled']);
    expect(db.personMessages).toEqual([]);
  });

  it('차단으로 닫혀도 이미 정해진 결과는 그대로 둔다', async () => {
    const db = new FakePrisma();
    const start = kst(13, 10);
    await connected(db, start, { outcome: 'established', outcomeAt: start });
    await db.block.create({ data: { blockerId: 'a', blockedId: 'b' } });
    await make(db, { open: false }).service.runOnce(new Date(start.getTime() + 5 * HOUR));
    expect(db.introductions[0]).toMatchObject({ status: 'expired', outcome: 'established', outcomeAt: start });
  });

  it('이 기능 전에 연결된 대화(서로 수락한 시각 없음)는 두 사람의 마지막 답 시각으로 기한을 판정한다 (Codex 12-21)', async () => {
    const db = new FakePrisma();
    const answered = kst(13, 10);
    const intro = await connected(db, kst(9, 10), { connectedAt: null });
    await db.introductionSide.create({ data: { introductionId: intro.id, userId: 'a', answer: 'accept', answeredAt: kst(11, 10) } });
    await db.introductionSide.create({ data: { introductionId: intro.id, userId: 'b', answer: 'accept', answeredAt: answered } });
    await make(db, { open: false }).service.runOnce(new Date(answered.getTime() + 50 * HOUR));
    expect(db.introductions[0]).toMatchObject({ outcome: 'noGreeting', outcomeAt: new Date(answered.getTime() + 48 * HOUR) });
  });

  it('이미 정해진 결과는 그대로 둔다', async () => {
    const db = new FakePrisma();
    const start = kst(13, 10);
    await connected(db, start, { outcome: 'established', outcomeAt: start });
    const { service } = make(db, { open: false });
    await service.runOnce(new Date(start.getTime() + 100 * HOUR));
    expect(db.introductions[0]).toMatchObject({ outcome: 'established', outcomeAt: start });
  });
});

describe('만난 다음 날 참석 묻기 (약속과 만남 설계 5장)', () => {
  const MEET = kst(19, 10);
  async function meeting(over: { when?: Date; status?: string; intro?: Record<string, unknown> } = {}) {
    const db = new FakePrisma();
    await ready(db, 'a', her());
    await ready(db, 'b', him());
    const intro = await db.introduction.create({
      data: { userAId: 'a', userBId: 'b', sentAt: kst(9, 5), expiresAt: kst(9, 8), status: 'connected', connectedAt: kst(9, 5), outcome: 'established', outcomeAt: kst(10, 5), ...over.intro },
    });
    const appt = await db.appointment.create({
      data: { introductionId: intro.id, proposerId: 'a', clientId: 'p1', when: over.when ?? MEET, place: '어니언 성수', venueId: 'onion-seongsu', status: over.status ?? 'confirmed' },
    });
    for (const userId of ['a', 'b']) await db.appointmentSide.create({ data: { appointmentId: appt.id, userId } });
    const made = make(db, { open: false });
    return { db, intro, appt, ...made };
  }
  const asks = (db: FakePrisma, userId: string) => db.galpiMessages.filter((m) => m.userId === userId && (m.quickReply as { type?: string } | null)?.type === 'meeting_attendance');

  it('다음 날 10시 회차에 두 사람 각자에게 한 번 묻는다 — 상대 이름 없이, 답 기한과 함께', async () => {
    const { db, appt, service, push } = await meeting();
    await service.runOnce(kst(10, 11));
    for (const userId of ['a', 'b']) {
      const [line] = asks(db, userId);
      expect(line).toMatchObject({ content: MEETING_COPY.askYesterday, quickReply: { type: 'meeting_attendance', appointmentId: appt.id, until: kst(0, 13).toISOString() } });
      expect(line.content).not.toMatch(/실명/);
    }
    expect(db.appointmentSides.every((s) => +s.askedAt === +kst(10, 11))).toBe(true);
    expect(db.galpiStates.find((s) => s.userId === 'a')).toMatchObject({ threadOpener: 'galpi', threadAt: kst(10, 11) });
    expect(push.sent.map((p) => p.to).sort()).toEqual(['tok-a', 'tok-b']);
    await service.askAttendance(kst(11, 11));
    await service.askAttendance(kst(10, 12));
    expect(asks(db, 'a')).toHaveLength(1);
  });

  it('경계 — 한국 9시 59분·사흘째는 묻지 않고, 이틀째에는 그저께로 묻는다', async () => {
    const early = await meeting();
    await early.service.askAttendance(kst(9, 11, 59));
    expect(asks(early.db, 'a')).toEqual([]);
    const late = await meeting();
    await late.service.askAttendance(kst(10, 13));
    expect(asks(late.db, 'a')).toEqual([]);
    const second = await meeting();
    await second.service.askAttendance(kst(10, 12));
    expect(asks(second.db, 'a')[0].content).toBe(MEETING_COPY.askDayBefore);
  });

  it('약속 뒤에 끝난 대화는 묻고, 약속 전에 끝났거나 취소된 약속은 묻지 않는다', async () => {
    const after = await meeting({ intro: { endedAt: kst(22, 10), endReason: 'polite', endedBy: 'b' } });
    await after.service.askAttendance(kst(10, 11));
    expect(asks(after.db, 'a')).toHaveLength(1);
    const before = await meeting({ intro: { endedAt: kst(18, 10), endReason: 'polite', endedBy: 'b' } });
    await before.service.askAttendance(kst(10, 11));
    expect(asks(before.db, 'a')).toEqual([]);
    const cancelled = await meeting({ status: 'cancelled' });
    await cancelled.service.askAttendance(kst(10, 11));
    expect(asks(cancelled.db, 'a')).toEqual([]);
  });

  it('상대가 차단해 끊긴 뒤에도 본인에게는 묻고, 정지된 본인에게는 묻지 않는다', async () => {
    const { db, service } = await meeting();
    await db.block.create({ data: { blockerId: 'b', blockedId: 'a' } });
    await service.runOnce(kst(10, 11));
    expect(asks(db, 'a')).toHaveLength(1);
    const paused = await meeting();
    paused.db.users.find((u) => u.id === 'b')!.status = 'suspended';
    await paused.service.askAttendance(kst(10, 11));
    expect([asks(paused.db, 'a').length, asks(paused.db, 'b').length]).toEqual([1, 0]);
  });

  it('묻고 몇 시간 뒤 글로 답해도 갈피가 연 대화다 — 하루 턴으로 세지 않는다 (설계 4-11·11장, 리뷰 12-21)', async () => {
    const { db, service } = await meeting();
    await service.askAttendance(kst(10, 11));
    const state = db.galpiStates.find((s) => s.userId === 'a')!;
    expect(openThread(state, kst(18, 11))).toBe('galpi');
  });

  it('한 사람 묻기가 실패해도 다른 사람과 짝 찾기는 이어진다 (리뷰 12-21)', async () => {
    const { db, service } = await meeting();
    const save = db.galpiMessage.create.bind(db.galpiMessage);
    db.galpiMessage.create = (async (args: Parameters<typeof save>[0]) => {
      if ((args.data as { userId?: string }).userId === 'a') throw new Error('boom');
      return save(args);
    }) as typeof save;
    const match = vi.spyOn(service, 'match').mockResolvedValue(0);
    service['config'] = { get: () => 'true' } as unknown as ConfigService;
    await service.runOnce(kst(10, 11));
    expect([asks(db, 'a').length, asks(db, 'b').length]).toEqual([0, 1]);
    expect(match).toHaveBeenCalled();
  });

  it('한 회차에 한 사람에게 한 통 — 물을 약속이 둘이면 다음 회차에 나머지', async () => {
    const { db, intro, service } = await meeting();
    const second = await db.appointment.create({ data: { introductionId: intro.id, proposerId: 'b', clientId: 'p2', when: kst(21, 10), place: '카페', status: 'confirmed' } });
    for (const userId of ['a', 'b']) await db.appointmentSide.create({ data: { appointmentId: second.id, userId } });
    await service.askAttendance(kst(10, 11));
    expect(asks(db, 'a')).toHaveLength(1);
    await service.askAttendance(kst(11, 11));
    expect(asks(db, 'a').map((m) => (m.quickReply as { appointmentId: string }).appointmentId)).toEqual([db.appointments[0].id, second.id]);
  });
});

describe('무시·노쇼·기다림이 짝 찾기에 미치는 것 (무시·노쇼·기다림 설계 4.2·5.1·6장)', () => {
  type Side = { sharedAt?: Date | null; answer?: string | null; answeredAt?: Date | null };
  let n = 0;
  /** 이미 닫힌 편지 — 상대는 짝 찾기에 나오지 않는 사람 */
  async function past(db: FakePrisma, me: string, sentAt: Date, mine: Side, theirs: Side, over: Record<string, unknown> = {}) {
    const other = `old${++n}`;
    const intro = await db.introduction.create({ data: { userAId: me, userBId: other, sentAt, expiresAt: new Date(sentAt.getTime() + 72 * HOUR), status: 'expired', closedReason: 'expired', closedAt: new Date(sentAt.getTime() + 72 * HOUR), ...over } });
    await db.introductionSide.create({ data: { introductionId: intro.id, userId: me, ...mine } });
    await db.introductionSide.create({ data: { introductionId: intro.id, userId: other, ...theirs } });
    return other;
  }
  const at = (d: Date, h: number) => new Date(d.getTime() + h * HOUR);
  /** 상대는 바로 수락했고 나는 공개만 하고 답하지 않은 편지 */
  const ignored = (db: FakePrisma, me: string, sentAt: Date) =>
    past(db, me, sentAt, { sharedAt: at(sentAt, 1) }, { sharedAt: at(sentAt, 1), answer: 'accept', answeredAt: at(sentAt, 2) });
  /** 상대가 바로 넘긴 편지 */
  const passed = (db: FakePrisma, me: string, sentAt: Date) =>
    past(db, me, sentAt, {}, { answer: 'pass', answeredAt: at(sentAt, 1) }, { status: 'passed', closedReason: 'pass', closedAt: at(sentAt, 1) });
  async function pair(db: FakePrisma) {
    await ready(db, 'a', her({ readyAt: kst(9, 1) }));
    await ready(db, 'b', him({ readyAt: kst(9, 2) }));
  }
  const prompts = (llm: MockLlmProvider) => llm.calls.flatMap((c) => c.messages.map((m) => m.content)).join('\n');

  it('받지 못한 편지는 이번 주·오늘 상한에도, 줄 서는 순서에도 들지 않는다', async () => {
    const db = new FakePrisma();
    await pair(db);
    await ready(db, 'z', her({ readyAt: kst(9, 3) }));
    // 금요일(12-25)에 다시 돈다 — a 는 이번 월요일 편지에 공개했지만 상대가 답하지 않았다
    await past(db, 'a', kst(9, 21), { sharedAt: kst(10, 21) }, {});
    const { service, llm } = make(db);
    expect(await service.runOnce(kst(14, 25))).toBe(1);
    expect(llm.calls[0].userId).toBe('a');
  });

  it('내가 답하지 않은 편지는 받은 편지다', async () => {
    const db = new FakePrisma();
    await pair(db);
    await past(db, 'a', kst(9, 21), {}, { sharedAt: kst(10, 21) });
    expect(await make(db).service.runOnce(kst(14, 25))).toBe(0);
  });

  it('답 없이 지나간 일이 거듭된 무료 사용자는 마지막 편지 14일 뒤에야 받는다', async () => {
    const db = new FakePrisma();
    await pair(db);
    await ignored(db, 'a', kst(12, 8)); // 12-11(금) 닫힘
    await ignored(db, 'a', kst(12, 9)); // 12-12(토) 닫힘 → 14일(월)부터 준다
    expect(await make(db).service.runOnce(kst(11, 23))).toBe(0);
    expect(await make(db).service.runOnce(kst(12, 23))).toBe(1);
  });

  it('노쇼로 멈춘 사람은 기준도 후보도 되지 않고, 안내 중·읽는 중에는 그대로 받는다', async () => {
    for (const [over, sent] of [[{ noticedAt: kst(10, 14) }, 0], [{ noticedAt: kst(10, 21) }, 1], [{ noticedAt: kst(10, 14), appealAt: kst(10, 15) }, 1]] as const) {
      const db = new FakePrisma();
      await pair(db);
      await db.noShowCase.create({ data: { userId: 'b', triggeredAt: kst(9, 10), ...over } });
      const { service, llm } = make(db);
      expect(await service.runOnce(NOW)).toBe(sent);
      if (!sent) expect(llm.calls).toHaveLength(0);
    }
  });

  it('갈피가 판단하는 사이 멈춤이 시작돼도 보내지 않는다', async () => {
    const db = new FakePrisma();
    await pair(db);
    const llm = new MockLlmProvider({
      respond: (request) => {
        if (!db.noShowCases.length) void db.noShowCase.create({ data: { userId: 'b', triggeredAt: kst(9, 1), noticedAt: kst(10, 14) } });
        return galpiMockRespond(request);
      },
    });
    expect(await make(db, { llm }).service.runOnce(NOW)).toBe(0);
    expect(db.introductions).toHaveLength(0);
  });

  const waited = (db: FakePrisma, userId: string, longSince = kst(10, 20)) => db.introductionWait.create({ data: { userId, days: 10, longSince } });

  it('오래 기다린 사람에게만 표시와 규칙이 붙는다 — 노쇼·넘겨짐·이름·횟수는 가지 않는다', async () => {
    const plain = new FakePrisma();
    await pair(plain);
    const first = make(plain);
    await first.service.runOnce(NOW);
    expect(prompts(first.llm)).not.toContain('오래 기다림');

    const db = new FakePrisma();
    await pair(db);
    await waited(db, 'a');
    for (let d = 1; d <= 5; d++) await passed(db, 'b', kst(10, d));
    const { service, llm } = make(db);
    await service.runOnce(NOW);
    const text = llm.calls[0].messages.map((m) => m.content).join('\n');
    expect(text.match(/\] 나이 \d+ · 생활권 서울 · 오래 기다림/g)).toHaveLength(2);
    expect(text).not.toMatch(/노쇼|넘겨|실명|10일|5번/);
  });

  it('오래 기다린 사람도 성별·나이·지역·차단·이미 소개됨은 넘지 못한다', async () => {
    const cases: [string, ReadyOptions, ((db: FakePrisma) => Promise<unknown>)?][] = [
      ['성별', her()],
      ['나이', him({ targetAgeMin: 50 })],
      ['지역', him({ meetingAreas: ['부산'] })],
      ['차단', him(), (db) => db.block.create({ data: { blockerId: 'b', blockedId: 'a' } })],
      ['이미 소개됨', him(), async (db) => {
        const old = await db.introduction.create({ data: { userAId: 'a', userBId: 'b', status: 'expired', closedReason: 'expired', sentAt: kst(10, 1), expiresAt: kst(10, 4), closedAt: kst(10, 4) } });
        for (const userId of ['a', 'b']) await db.introductionSide.create({ data: { introductionId: old.id, userId } });
      }],
    ];
    for (const [name, partner, setup] of cases) {
      const db = new FakePrisma();
      await ready(db, 'a', her({ birthYear: 1996 }));
      await ready(db, 'b', partner);
      await setup?.(db);
      await waited(db, 'a');
      await waited(db, 'b');
      const { service, llm } = make(db);
      expect(await service.runOnce(NOW), name).toBe(0);
      expect(llm.calls, name).toHaveLength(0);
    }
  });

  it('오늘 보내지 않음을 받은 뒤 표시가 새로 붙으면 그 사람만 한 번 더 판단한다', async () => {
    const db = new FakePrisma();
    await pair(db);
    const { service, llm } = make(db, { llm: new MockLlmProvider({ respond: () => '{"pick": null}' }) });
    await service.runOnce(kst(9));
    llm.calls.length = 0;
    await waited(db, 'a', kst(10));
    await service.runOnce(new Date(kst(10).getTime() + 40));
    expect(llm.calls.map((c) => c.userId)).toEqual(['a']);
    await service.runOnce(kst(11));
    expect(llm.calls).toHaveLength(1);
  });
});
