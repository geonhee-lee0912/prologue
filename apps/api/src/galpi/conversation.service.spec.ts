import { Logger } from '@nestjs/common';
import { ErrorCode, GALPI_COPY, GALPI_SKIP_TEXT, type LlmMessage, MASKED_TEXT_DISPLAY, MockLlmProvider } from '@prologue/shared';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { GalpiAccessService } from './access.service';
import { EmptyOutsideFacts } from './agent/outside-facts';
import type { GateOverrides } from './agent/talk-gate';
import { ConversationService } from './conversation.service';
import { completeReply } from './reply-llm';
import { FakePrisma, type FakeUserInput } from './testing/fake-prisma';
import type { IngestService } from './wiki/ingest.service';

const NOW = new Date('2026-10-11T03:00:00Z');

function reply(text: string, extra: Record<string, unknown> = {}) {
  return JSON.stringify({ messages: [{ text, expression: 'curious' }], quickReply: null, signals: { userUsedCasual: false, crisis: 'none' }, ...extra });
}

/** 보낼 때마다 새 clientId — 앱이 말마다 하나씩 만든다 */
let seq = 0;
const cid = () => `c${(seq += 1)}`;

function setup(user: Partial<FakeUserInput> = {}, gate: GateOverrides = {}) {
  const db = new FakePrisma();
  db.addUser({ id: 'u1', displayName: '지은', ...user });
  const prisma = db as unknown as PrismaService;
  const ingest = { runForUser: vi.fn().mockResolvedValue(undefined) };
  const service = new ConversationService(prisma, new GalpiAccessService(prisma), ingest as unknown as IngestService, new EmptyOutsideFacts(), gate);
  return { db, ingest, service };
}

async function started(user: Partial<FakeUserInput> = {}, gate: GateOverrides = {}) {
  const ctx = setup(user, gate);
  await ctx.service.start('u1', NOW);
  return ctx;
}

const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);

/** 짝 없는 서로게이트가 없는 글 — DB 와 JSON 에서 깨지지 않는다 */
const wellFormed = (text: string) => !/\p{Surrogate}/u.test(text);

// 서고 수집이 실패하는 시험은 경고 로그를 남긴다 — 출력에 섞이지 않게 막고, 무엇을 남겼는지 확인한다
let warn: MockInstance<Logger['warn']>;

beforeEach(() => {
  warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  warn.mockRestore();
});

const warned = () => warn.mock.calls.map((call) => String(call[0])).join('\n');

/**
 * FakePrisma 의 $transaction 은 되돌리지 않는다. 진짜 DB 처럼 — 안에서는 복사본에 쓰고, 끝까지 가면 반영하고, 던지면 버린다.
 * 콜백에 넘긴 tx 가 아닌 바깥 클라이언트로 쓴 것은 트랜잭션에 묶이지 않는다. 호출이 하나일 때만 쓴다(행 잠금은 흉내 내지 않는다)
 * (quick-reply.service.spec.ts 의 같은 이름 도우미와 같다)
 */
function realTransactions(db: FakePrisma, patch: (tx: FakePrisma) => void): void {
  db.$transaction = async (fn) => {
    const tx = new FakePrisma();
    const copy = tx as unknown as Record<string, unknown>;
    for (const [key, rows] of Object.entries(db)) if (Array.isArray(rows)) copy[key] = structuredClone(rows);
    patch(tx);
    const result = await fn(tx);
    for (const [key, rows] of Object.entries(copy)) if (Array.isArray(rows)) (db as unknown as Record<string, unknown>)[key] = rows;
    return result;
  };
}

describe('받기와 예약 (에이전트 설계 13.2)', () => {
  it('말을 저장하고 바로 돌려주며 답을 예약한다', async () => {
    const { db, service } = await started();
    const result = await service.send('u1', { text: '퇴근하고 걸어요', clientId: cid() }, later(1));
    expect(result.messages).toHaveLength(1);
    expect(result.messages[0]).toMatchObject({ from: 'me', text: '퇴근하고 걸어요' });
    expect(db.galpiStates[0]).toMatchObject({ replyDueAt: new Date(later(1).getTime() + 4_000), replyTier: 'normal', replyChoiceAnswer: false });
    expect(result.status).toEqual({ input: 'free', writing: true, introReady: false });
  });

  it('연달아 보낸 말은 같은 답에 모인다', async () => {
    const { db, service } = await started();
    await service.send('u1', { text: '오늘', clientId: cid() }, later(1));
    const due = db.galpiStates[0].replyDueAt;
    await service.send('u1', { text: '비 왔어요', clientId: cid() }, new Date(later(1).getTime() + 2_000));
    expect(db.galpiStates[0]).toMatchObject({ replyDueAt: due, dayBatches: 1, userTurns: 2 });
  });

  it('같은 clientId 는 한 번만 저장하고 세지 않는다', async () => {
    const { db, service } = await started();
    const first = await service.send('u1', { text: '안녕', clientId: 'same' }, later(1));
    const again = await service.send('u1', { text: '안녕', clientId: 'same' }, later(2));
    expect(db.galpiMessages.filter((m) => m.sender === 'user')).toHaveLength(1);
    expect(again.messages.map((m) => m.id)).toEqual([first.messages[0].id]);
    expect(db.galpiStates[0]).toMatchObject({ userTurns: 1, dayBatches: 1, replyDueAt: new Date(later(1).getTime() + 4_000) });
  });

  it('동시에 같은 clientId 가 와도 하나만 남는다', async () => {
    const { db, service } = await started();
    const [a, b] = await Promise.all([
      service.send('u1', { text: '안녕', clientId: 'same' }, later(1)),
      service.send('u1', { text: '안녕', clientId: 'same' }, later(1)),
    ]);
    expect(db.galpiMessages.filter((m) => m.sender === 'user')).toHaveLength(1);
    expect(a.messages[0].id).toBe(b.messages[0].id);
  });

  it.each([
    ['같은 날', '2026-10-11', 0],
    ['날이 막 바뀐 때', '2026-10-10', 5],
  ])('겹쳐 온 두 말은 묶음 하나로 한 번만 센다 — 답 예약을 차지한 요청만 센다 (%s, PR 14 Codex 3차 P2)', async (_label, dayKey, dayBatches) => {
    const { db, service } = await started();
    Object.assign(db.galpiStates[0], { dayKey, dayBatches });
    // 두 요청이 모두 예약 전 상태를 읽은 뒤에야 저장으로 넘어가게 한다
    const read = db.galpiState.findUnique.bind(db.galpiState);
    let waiting = 2;
    let release: () => void = () => undefined;
    const bothRead = new Promise<void>((resolve) => (release = resolve));
    db.galpiState.findUnique = async (args) => {
      const row = await read(args);
      if (waiting > 0) {
        waiting -= 1;
        if (waiting === 0) release();
        await bothRead;
      }
      return row;
    };
    await Promise.all([
      service.send('u1', { text: '오늘', clientId: cid() }, later(1)),
      service.send('u1', { text: '비 왔어요', clientId: cid() }, later(1)),
    ]);
    expect(db.galpiStates[0]).toMatchObject({ dayBatches: 1, userTurns: 2, replyDueAt: new Date(later(1).getTime() + 4_000) });
  });

  it('기다리는 답이 있어도 선택지 답은 바로 답하게 당기고 선택지 답으로 표시한다 (PR 14 Codex 4차 P2)', async () => {
    const { db, service } = await started();
    await service.send('u1', { text: '음 글쎄요', clientId: cid() }, later(1));
    expect(db.galpiStates[0]).toMatchObject({ replyTier: 'normal', replyChoiceAnswer: false });
    const at = new Date(later(1).getTime() + 1_000);
    await service.acceptChoice('u1', '산책이요', at);
    expect(db.galpiStates[0]).toMatchObject({ replyDueAt: at, replyTier: 'now', replyChoiceAnswer: true, dayBatches: 1 });
  });

  it('마지막으로 말한 시각은 뒤로 가지 않는다 — 겹친 요청 중 먼저 시작한 쪽이 늦게 끝나도 (PR 14 Codex P1)', async () => {
    const { db, service } = await started();
    await service.send('u1', { text: '나중 말', clientId: cid() }, later(2));
    // 먼저 시작했지만 늦게 끝난 요청 — 답 묶음의 끝(lastUserMessageAt)을 앞당기면 나중 말이 답에서 빠진다
    await service.send('u1', { text: '먼저 말', clientId: cid() }, later(1));
    // 늦게 저장된 말은 저장 순서대로 나중 말 바로 뒤에 놓인다 (PR 14 Codex 4차) — 시각은 앞으로만 간다
    expect(db.galpiStates[0].lastUserMessageAt).toEqual(new Date(later(2).getTime() + 1));
  });

  it('저장 뒤 상태 갱신·답 예약이 실패하면 말도 남지 않는다 — 같은 clientId 로 다시 보내면 처음처럼 받고 답을 예약한다 (PR 14 Codex P2)', async () => {
    const { db, service } = await started();
    let fail = true;
    const failOnce = (target: FakePrisma) => {
      const original = target.galpiState.updateMany.bind(target.galpiState);
      target.galpiState.updateMany = async (args) => {
        if (fail) {
          fail = false;
          throw new Error('db hiccup');
        }
        return original(args);
      };
    };
    failOnce(db);
    realTransactions(db, failOnce);
    await expect(service.send('u1', { text: '안녕', clientId: 'same' }, later(1))).rejects.toThrow('db hiccup');
    await service.send('u1', { text: '안녕', clientId: 'same' }, later(2));
    expect(db.galpiMessages.filter((m) => m.sender === 'user')).toHaveLength(1);
    expect(db.galpiStates[0]).toMatchObject({ userTurns: 1, dayBatches: 1, replyDueAt: new Date(later(2).getTime() + 4_000) });
  });

  it('위기 신호는 텀 없이 안전 안내를 돌려주고 기다리던 답을 지운다', async () => {
    const { db, service } = await started();
    await service.send('u1', { text: '오늘 힘들었어요', clientId: cid() }, later(1));
    const result = await service.send('u1', { text: '요즘 죽고 싶어요', clientId: cid() }, later(1));
    expect(result.messages.map((m) => m.text)).toEqual(['요즘 죽고 싶어요', GALPI_COPY.crisis.selfHarm]);
    expect(db.galpiStates[0]).toMatchObject({ replyDueAt: null, replyTier: null });
    expect(result.status?.writing).toBe(false);
  });

  it('모이는 기간에는 몇 번을 보내도 세지 않는다', async () => {
    const { db, service } = await started({}, { gathering: true, limit: 1 });
    db.galpiStates[0].knownAt = NOW;
    for (let i = 1; i <= 3; i += 1) {
      const result = await service.send('u1', { text: `이야기 ${i}`, clientId: cid() }, later(i * 70));
      db.galpiStates[0].replyDueAt = null;
      expect(result.status?.input).toBe('free');
    }
    expect(db.galpiStates[0].dayFreeUsed).toBe(0);
  });

  it('사용자가 연 대화는 묶음마다 하루 횟수로 센다', async () => {
    const { db, service } = await started({}, { gathering: false, limit: 3 });
    db.galpiStates[0].knownAt = NOW;
    await service.send('u1', { text: '하나', clientId: cid() }, later(1));
    await service.send('u1', { text: '둘', clientId: cid() }, later(1));
    expect(db.galpiStates[0]).toMatchObject({ dayFreeUsed: 1, threadOpener: 'user', threadAt: later(1) });
  });

  it('다 찬 뒤 새로 열면 GALPI_DAILY_LIMIT 로 거절하고 저장하지 않는다', async () => {
    const { db, service } = await started({}, { gathering: false, limit: 1 });
    Object.assign(db.galpiStates[0], { knownAt: NOW, dayKey: '2026-10-11', dayFreeUsed: 1, threadOpener: null });
    await expect(service.send('u1', { text: '또 왔어요', clientId: cid() }, later(1))).rejects.toMatchObject({ code: ErrorCode.GALPI_DAILY_LIMIT });
    expect(db.galpiMessages.filter((m) => m.sender === 'user')).toHaveLength(0);
    expect(await service.status('u1', later(1))).toEqual({ input: 'closed', writing: false, introReady: false });
  });

  it('다 찼어도 갈피가 연 대화에는 답할 수 있다', async () => {
    const { db, service } = await started({}, { gathering: false, limit: 1 });
    Object.assign(db.galpiStates[0], { knownAt: NOW, dayKey: '2026-10-11', dayFreeUsed: 1, threadOpener: 'galpi', threadAt: later(1) });
    expect((await service.status('u1', later(2))).input).toBe('reply_only');
    await service.send('u1', { text: '응 잘 지냈어', clientId: cid() }, later(2));
    expect(db.galpiStates[0]).toMatchObject({ dayFreeUsed: 1, threadOpener: 'galpi' });
  });

  it('갈피가 먼저 건 말에는 한참 뒤에 답해도 받는다 — 답하기 전까지 그 대화는 닫히지 않는다', async () => {
    const { db, service } = await started({}, { gathering: false, limit: 1 });
    Object.assign(db.galpiStates[0], { knownAt: NOW, dayKey: '2026-10-11', dayFreeUsed: 1, threadOpener: 'galpi', threadAt: later(1), unansweredProactive: 1 });
    expect((await service.status('u1', later(91))).input).toBe('reply_only');
    await service.send('u1', { text: '아까 못 봤어요', clientId: cid() }, later(91));
    expect(db.galpiStates[0]).toMatchObject({ dayFreeUsed: 1, threadOpener: 'galpi', unansweredProactive: 0 });
  });

  it('한국 날짜가 바뀌면 하루 횟수가 0 부터 다시 센다', async () => {
    const { db, service } = await started({}, { gathering: false, limit: 1 });
    Object.assign(db.galpiStates[0], { knownAt: NOW, dayKey: '2026-10-11', dayFreeUsed: 1, dayBatches: 9, threadOpener: null });
    // 한국 시간 다음 날 0시 1분
    await service.send('u1', { text: '좋은 아침', clientId: cid() }, new Date('2026-10-11T15:01:00Z'));
    expect(db.galpiStates[0]).toMatchObject({ dayKey: '2026-10-12', dayFreeUsed: 1, dayBatches: 1 });
  });

  it('짧은 답은 연속 수를 세고, 긴 답이면 0 으로 돌린다', async () => {
    const { db, service } = await started();
    await service.send('u1', { text: '네', clientId: cid() }, later(1));
    await service.send('u1', { text: 'ㅎㅎ', clientId: cid() }, later(1));
    expect(db.galpiStates[0].shortAnswerStreak).toBe(2);
    await service.send('u1', { text: '오늘은 퇴근하고 한강까지 걸었어요', clientId: cid() }, later(1));
    expect(db.galpiStates[0].shortAnswerStreak).toBe(0);
  });

  it('선택지로 고른 답은 바로 답하게 예약한다', async () => {
    const { db, service } = await started();
    const saved = await service.acceptChoice('u1', '산책이요', later(1));
    expect(saved).toMatchObject({ sender: 'user', content: '산책이요', clientId: null });
    expect(db.galpiStates[0]).toMatchObject({ replyDueAt: later(1), replyTier: 'now', replyChoiceAnswer: true, shortAnswerStreak: 0 });
  });

  it('status 는 대기 중인 답이 있으면 writing 이다', async () => {
    const { service } = await started();
    expect(await service.status('u1', later(1))).toEqual({ input: 'free', writing: false, introReady: false });
    await service.send('u1', { text: '안녕', clientId: cid() }, later(1));
    expect(await service.status('u1', later(1))).toEqual({ input: 'free', writing: true, introReady: false });
  });

  it('history after 는 그 뒤의 말만 오래된 순으로 준다', async () => {
    const { db, service } = await started();
    const all = await service.history('u1', {});
    await db.galpiMessage.create({ data: { userId: 'u1', sender: 'galpi', content: '나중 말', createdAt: later(3) } });
    const page = await service.history('u1', { after: all.messages[2].id });
    expect(page.messages.map((m) => m.text)).toEqual([all.messages[3].text, '나중 말']);
    await expect(service.history('u1', { after: 'nope' })).resolves.toEqual({ messages: [] });
  });
});
describe('첫 만남 (갈피 문서 3.6 ③)', () => {
  it('손 흔드는 이모티콘과 고정 대사 세 줄을 놓는다', async () => {
    const { service } = setup();
    const result = await service.start('u1', NOW);
    expect(result.messages.map((m) => m.kind)).toEqual(['emoticon', 'text', 'text', 'text']);
    expect(result.messages.slice(1).map((m) => m.text)).toEqual([...GALPI_COPY.firstMeeting]);
  });

  it('두 번 불러도, 동시에 불러도 한 번만 놓는다 (리뷰 2)', async () => {
    const { db, service } = setup();
    await service.start('u1', NOW);
    await service.start('u1', later(1));
    expect(db.galpiMessages).toHaveLength(4);

    const other = setup();
    await Promise.all([other.service.start('u1', NOW), other.service.start('u1', NOW)]);
    expect(other.db.galpiMessages).toHaveLength(4);
    expect(other.db.galpiStates).toHaveLength(1);
  });

  it('동의가 없으면 첫 만남도 열리지 않지만 기록 보기는 된다', async () => {
    const { service } = setup({ consents: [] });
    await expect(service.start('u1', NOW)).rejects.toMatchObject({ code: ErrorCode.AI_CONSENT_REQUIRED });
    await expect(service.history('u1', {})).resolves.toEqual({ messages: [] });
  });
});

describe('말 주고받기', () => {
  it('첫 만남 전에 말하면 GALPI_NOT_STARTED', async () => {
    const { service } = setup();
    await expect(service.send('u1', { clientId: cid(), text: '안녕' }, NOW)).rejects.toMatchObject({ code: ErrorCode.GALPI_NOT_STARTED });
  });

  it('빈 말은 받지 않는다', async () => {
    const { service } = await started();
    await expect(service.send('u1', { clientId: cid(), text: '   ' }, later(1))).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });
  });

  it('내 말은 연락처를 지우고 민감정보를 가려 저장한다', async () => {
    const { db, service } = await started();
    const result = await service.send('u1', { clientId: cid(), text: '제 번호는 010-1234-5678 이고 우울증이 있어요' }, later(1));

    const saved = db.galpiMessages.find((m) => m.sender === 'user');
    expect(saved).toMatchObject({ content: '제 번호는 [연락처] 이고 [민감정보:건강]이 있어요', sensitiveCategories: ['HEALTH'] });
    expect(result.messages[0]).toMatchObject({ from: 'me', text: `제 번호는 [연락처] 이고 ${MASKED_TEXT_DISPLAY}이 있어요` });
    expect(result.messages).toHaveLength(1);
  });


  it('위기 신호면 LLM 없이 안전 안내를 한다', async () => {
    const { db, service } = await started();
    const result = await service.send('u1', { clientId: cid(), text: '요즘 죽고 싶어요' }, later(1));
    expect(result.messages[1]).toMatchObject({ from: 'galpi', text: GALPI_COPY.crisis.selfHarm });
    expect(db.galpiMessages.find((m) => m.safety)).toBeTruthy();
  });

  it('자모를 풀어 쓴 한글(NFD)로 와도 위기 신호를 잡고, 붙인 꼴(NFC)로 가려 저장한다', async () => {
    const { db, service } = await started();
    const result = await service.send('u1', { clientId: cid(), text: '요즘 우울증 때문에 죽고 싶어요'.normalize('NFD') }, later(1));
    expect(db.galpiMessages.find((m) => m.sender === 'user')).toMatchObject({
      content: '요즘 [민감정보:건강] 때문에 죽고 싶어요',
      sensitiveCategories: ['HEALTH'],
    });
    expect(result.messages.map((m) => m.text)).toEqual([`요즘 ${MASKED_TEXT_DISPLAY} 때문에 죽고 싶어요`, GALPI_COPY.crisis.selfHarm]);
    expect(db.galpiMessages.filter((m) => m.safety).map((m) => m.content)).toEqual([GALPI_COPY.crisis.selfHarm]);
  });










  it('알아가는 동안 내 말이 4번 쌓이면 서고 수집을 띄운다, 알게 된 뒤에는 띄우지 않는다', async () => {
    const { db, ingest, service } = await started();
    for (let i = 1; i <= 4; i += 1) await service.send('u1', { clientId: cid(), text: `이야기 ${i}` }, later(i));
    expect(ingest.runForUser).toHaveBeenCalledTimes(1);
    db.galpiStates[0].knownAt = NOW;
    db.galpiStates[0].turnsSinceIngest = 10;
    await service.send('u1', { clientId: cid(), text: '이야기 5' }, later(5));
    expect(ingest.runForUser).toHaveBeenCalledTimes(1);
  });

  it('"다른 얘기 할래요"는 턴으로 세지 않는다', async () => {
    const { db, service } = await started();
    const result = await service.send('u1', { clientId: cid(), text: '', skipped: true }, later(1));
    expect(result.messages[0]).toMatchObject({ from: 'me', text: GALPI_SKIP_TEXT });
    expect(db.galpiStates[0].userTurns).toBe(0);
  });



  it('내가 말하면 답 없는 먼저 말 걸기 수가 0 이 된다 (스펙 7장)', async () => {
    const { db, service } = await started();
    db.galpiStates[0].unansweredProactive = 2;
    await service.send('u1', { clientId: cid(), text: '안녕' }, later(1));
    expect(db.galpiStates[0]).toMatchObject({ unansweredProactive: 0, lastUserMessageAt: later(1) });
  });
});

describe('기록', () => {
  it('before 로 앞쪽을 이어서 본다', async () => {
    const { service } = await started();
    const all = await service.history('u1', {});
    const page = await service.history('u1', { before: all.messages[2].id });
    expect(page.messages.map((m) => m.id)).toEqual(all.messages.slice(0, 2).map((m) => m.id));
  });

  it('limit 은 1~100 사이로 맞춘다 — 0·음수·소수·숫자가 아닌 값은 기본값', async () => {
    const { db, service } = await started();
    const all = await service.history('u1', {});
    expect((await service.history('u1', { limit: 2 })).messages.map((m) => m.id)).toEqual(all.messages.slice(-2).map((m) => m.id));
    for (const limit of [0, -3, 1.5, Number.NaN]) {
      expect((await service.history('u1', { limit })).messages).toHaveLength(4);
    }
    for (let i = 0; i < 120; i += 1) {
      await db.galpiMessage.create({ data: { userId: 'u1', sender: 'user', content: `말 ${i}`, createdAt: new Date(NOW.getTime() + 10_000 + i) } });
    }
    expect((await service.history('u1', { limit: 1000 })).messages).toHaveLength(100);
  });

  it('없는 before(지워졌거나 남의 것)는 빈 기록이다 — 가장 최근 쪽을 다시 주지 않는다', async () => {
    const { db, service } = await started();
    db.addUser({ id: 'u2', displayName: '민수' });
    const theirs = await db.galpiMessage.create({ data: { userId: 'u2', sender: 'user', content: '남의 말', createdAt: later(5) } });
    await expect(service.history('u1', { before: 'nope' })).resolves.toEqual({ messages: [] });
    await expect(service.history('u1', { before: theirs.id })).resolves.toEqual({ messages: [] });
  });

  it('남의 기록은 보이지 않는다', async () => {
    const { db, service } = await started();
    db.addUser({ id: 'u2', displayName: '민수' });
    await db.galpiMessage.create({ data: { userId: 'u2', sender: 'user', content: '남의 말', createdAt: later(5) } });
    const all = await service.history('u1', {});
    expect(all.messages).toHaveLength(4);
    expect(all.messages.map((m) => m.text)).not.toContain('남의 말');
  });
});

describe('깨진 글자 (리뷰 1 — 저장이 거절돼 500 이 나지 않는다)', () => {
  it('내 말의 짝 없는 서로게이트·널 문자는 빼고 저장한다', async () => {
    const { db, service } = await started();
    const result = await service.send('u1', { clientId: cid(), text: '퇴근하고\ud83d 걸어요\u0000 🙂' }, later(1));
    expect(db.galpiMessages.find((m) => m.sender === 'user')?.content).toBe('퇴근하고 걸어요 🙂');
    expect(result.messages[0].text).toBe('퇴근하고 걸어요 🙂');
  });

  it('깨진 글자 뒤에 가려져 있던 앞뒤 공백도 다듬는다', async () => {
    const { db, service } = await started();
    await service.send('u1', { clientId: cid(), text: '\ud83d  안녕  \ud83d' }, later(1));
    expect(db.galpiMessages.find((m) => m.sender === 'user')?.content).toBe('안녕');
  });

  it('깨진 글자뿐인 말은 빈 말이다 — 아무것도 저장하지 않는다', async () => {
    const { db, service } = await started();
    await expect(service.send('u1', { clientId: cid(), text: ' \ud83d\u0000 ' }, later(1))).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });
    expect(db.galpiMessages.filter((m) => m.sender === 'user')).toHaveLength(0);
  });

  it('1000자 한도는 코드 포인트로 센다 — 이모지를 반으로 가르지 않는다', async () => {
    const { db, service } = await started();
    await service.send('u1', { clientId: cid(), text: `가${'🙂'.repeat(1000)}` }, later(1));
    const saved = db.galpiMessages.find((m) => m.sender === 'user')?.content ?? '';
    expect([...saved]).toHaveLength(1000);
    expect(wellFormed(saved)).toBe(true);
  });

  it('풀어 쓴 한글(NFD)은 붙인 꼴로 바꾼 뒤에 1000자를 센다 — 자모 수로 세어 반만 남기지 않는다', async () => {
    const { db, service } = await started();
    // 풀어 쓰면 '가' 한 글자가 코드 포인트 둘이다
    await service.send('u1', { clientId: cid(), text: '가'.repeat(1000).normalize('NFD') }, later(1));
    expect(db.galpiMessages.find((m) => m.sender === 'user')?.content).toBe('가'.repeat(1000));
  });
});

describe('말 주고받기 — 더 살펴볼 것', () => {
  it('동의를 철회했으면 말을 받지 않는다 (CLAUDE.md 10.2c)', async () => {
    const { db, service } = await started();
    db.users[0].consents.push({ consentType: 'sensitive_info', agreed: false, agreedAt: new Date('2026-10-05T00:00:00Z') });
    await expect(service.send('u1', { clientId: cid(), text: '안녕' }, later(1))).rejects.toMatchObject({ code: ErrorCode.AI_CONSENT_REQUIRED });
    expect(db.galpiMessages.filter((m) => m.sender === 'user')).toHaveLength(0);
  });







  it('서고 수집이 실패해도 대화는 이어지고, 로그에는 사용자 ID 만 남는다', async () => {
    const { ingest, service } = await started();
    ingest.runForUser.mockRejectedValue(new Error('boom 이야기 3'));
    for (let i = 1; i <= 4; i += 1) await service.send('u1', { clientId: cid(), text: `이야기 ${i}` }, later(i));
    await new Promise((resolve) => setImmediate(resolve));
    expect(ingest.runForUser).toHaveBeenCalledTimes(1);
    expect(warned()).toContain('inline ingest failed user=u1');
    expect(warned()).not.toContain('boom');
    expect(warned()).not.toContain('이야기');
  });
});

describe('갈피 답 받기 (reply-llm — 먼저 말 걸기도 쓴다)', () => {
  const messages: LlmMessage[] = [
    { role: 'system', content: '규칙' },
    { role: 'user', content: '안녕' },
  ];
  const noQuickWord = (text: string) => (text.includes('빨리') ? ['빨리'] : []);
  const request = { userId: 'u1', purpose: 'reply' as const, messages };
  const signal = (crisis: string) => ({ signals: { userUsedCasual: false, crisis } });

  it('출력 한도는 2000 토큰이다 — 보이지 않는 추론도 이 안에서 써서, 400 이면 답이 비어 버린다 (실제 GPT-6 Luna 평가 12-13)', async () => {
    const llm = new MockLlmProvider({ responses: [reply('좋다.')] });
    await completeReply(llm, request);
    expect(llm.calls[0].maxOutputTokens).toBe(2000);
  });

  describe('수에 맞는 모양 (shape) — 실제 평가 12-13', () => {
    const noQuestion = (r: { bubbles: { text: string }[] }) => (r.bubbles.some((b) => b.text.includes('?')) ? '질문 없이 다시 답한다.' : null);

    it('모양이 어긋나면 알리고 한 번 다시 묻는다', async () => {
      const llm = new MockLlmProvider({ responses: [reply('좋네요. 뭐 했어요?'), reply('좋네요.')] });
      const { reply: accepted } = await completeReply(llm, request, undefined, noQuestion);
      expect(accepted?.bubbles[0].text).toBe('좋네요.');
      expect(llm.calls[1].messages[llm.calls[1].messages.length - 1].content).toContain('질문 없이 다시 답한다.');
    });

    it('다시 물어도 어긋나면 두 번째 답을 그대로 쓴다 — 대체 문장보다 낫다', async () => {
      const llm = new MockLlmProvider({ responses: [reply('뭐 했어요?'), reply('누구랑요?')] });
      const { reply: accepted } = await completeReply(llm, request, undefined, noQuestion);
      expect(accepted?.bubbles[0].text).toBe('누구랑요?');
    });

    it('다시 물은 답을 읽을 수 없으면 모양만 어긋났던 첫 답을 쓴다', async () => {
      const llm = new MockLlmProvider({ responses: [reply('뭐 했어요?'), 'not json'] });
      const { reply: accepted } = await completeReply(llm, request, undefined, noQuestion);
      expect(accepted?.bubbles[0].text).toBe('뭐 했어요?');
    });
  });

  it('extraBanned 가 찾은 말이 있으면 그 말을 알리고 한 번 다시 묻는다', async () => {
    const llm = new MockLlmProvider({ responses: [reply('오늘은 빨리 와요.'), reply('오늘은 천천히 와요.')] });
    const { reply: accepted, crisis } = await completeReply(llm, { userId: 'u1', purpose: 'proactive', messages }, noQuickWord);
    expect(accepted?.bubbles[0].text).toBe('오늘은 천천히 와요.');
    expect(crisis).toBe('none');
    expect(llm.calls.map((call) => call.purpose)).toEqual(['proactive', 'proactive']);
    expect(llm.calls[1].messages[llm.calls[1].messages.length - 1].content).toContain('쓰지 않는 말(빨리)');
    // 다시 묻는 말은 원래 대화 뒤에 덧붙는다 — 원래 요청은 바뀌지 않는다
    expect(llm.calls[1].messages.slice(0, messages.length)).toEqual(messages);
  });

  it('두 번째도 안 되면 reply 가 null 이다 — 세 번째는 묻지 않는다', async () => {
    const llm = new MockLlmProvider({ responses: [reply('빨리 와요.'), reply('빨리 와요.'), reply('천천히 와요.')] });
    expect(await completeReply(llm, { userId: 'u1', purpose: 'proactive', messages }, noQuickWord)).toEqual({ reply: null, crisis: 'none' });
    expect(llm.calls).toHaveLength(2);
  });

  it('LLM 이 실패하면 다시 묻지 않고 reply 가 null, 신호는 없다', async () => {
    const complete = vi.fn().mockRejectedValue(new Error('down'));
    expect(await completeReply({ complete }, request)).toEqual({ reply: null, crisis: 'none' });
    expect(complete).toHaveBeenCalledTimes(1);
  });

  it('받아들인 답이면 crisis 는 그 답이 알린 신호와 같다', async () => {
    const llm = new MockLlmProvider({ responses: [reply('많이 무서웠겠어요.', signal('danger'))] });
    const { reply: accepted, crisis } = await completeReply(llm, request);
    expect(crisis).toBe('danger');
    expect(accepted?.signals.crisis).toBe('danger');
    expect(llm.calls).toHaveLength(1);
  });

  it.each([
    ['self_harm', 'none', 'self_harm'],
    ['none', 'self_harm', 'self_harm'],
    ['danger', 'self_harm', 'self_harm'],
    ['self_harm', 'danger', 'self_harm'],
    ['danger', 'none', 'danger'],
    ['none', 'danger', 'danger'],
    ['none', 'none', 'none'],
  ])('두 답이 모두 금지 표현으로 버려져도 신호는 남는다 — 첫 답 %s, 둘째 답 %s → %s (self_harm > danger > none)', async (first, second, expected) => {
    const llm = new MockLlmProvider({ responses: [reply('운명 같은 말.', signal(first)), reply('운명 같은 말.', signal(second))] });
    expect(await completeReply(llm, request)).toEqual({ reply: null, crisis: expected });
  });

  it('extraBanned 로 버려진 답이 알린 신호도 남는다', async () => {
    const llm = new MockLlmProvider({ responses: [reply('빨리 와요.', signal('self_harm')), reply('빨리 와요.')] });
    expect(await completeReply(llm, { ...request, purpose: 'proactive' }, noQuickWord)).toEqual({ reply: null, crisis: 'self_harm' });
  });

  it('읽을 수 없는 시도는 신호가 없다 — 읽은 시도가 알린 신호만 센다', async () => {
    const llm = new MockLlmProvider({ responses: ['안녕하세요!', reply('운명 같은 말.', signal('danger'))] });
    expect(await completeReply(llm, request)).toEqual({ reply: null, crisis: 'danger' });
  });

  it('쓸 수 있는 말풍선이 없는 답이 알린 신호도 센다 — 받아들인 답의 신호도 그 값으로 맞춘다', async () => {
    const noBubble = '{"bubbles":[],"signals":{"crisis":"self_harm"}}';
    expect(await completeReply(new MockLlmProvider({ responses: [noBubble, '깨진 답'] }), request)).toEqual({ reply: null, crisis: 'self_harm' });

    const llm = new MockLlmProvider({ responses: [noBubble, reply('많이 힘들었겠어요.')] });
    const { reply: accepted, crisis } = await completeReply(llm, request);
    expect(llm.calls).toHaveLength(2);
    expect(accepted?.bubbles[0].text).toBe('많이 힘들었겠어요.');
    expect(crisis).toBe('self_harm');
    expect(accepted?.signals.crisis).toBe('self_harm');
  });

  it('다시 물어 받은 답이 괜찮아도 버려진 첫 답의 더 강한 신호가 남고, 받아들인 답의 신호도 그 값으로 맞춘다', async () => {
    const llm = new MockLlmProvider({ responses: [reply('운명 같은 말.', signal('self_harm')), reply('힘들었겠어요.', signal('danger'))] });
    const { reply: accepted, crisis } = await completeReply(llm, request);
    expect(accepted?.bubbles[0].text).toBe('힘들었겠어요.');
    expect(crisis).toBe('self_harm');
    expect(accepted?.signals.crisis).toBe('self_harm');
  });

  it('버려진 첫 답이 신호를 알리고 다시 묻다가 LLM 이 실패해도 신호는 남는다', async () => {
    const complete = vi
      .fn()
      .mockResolvedValueOnce({ content: reply('운명 같은 말.', signal('self_harm')), inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 })
      .mockRejectedValue(new Error('down'));
    expect(await completeReply({ complete }, request)).toEqual({ reply: null, crisis: 'self_harm' });
    expect(complete).toHaveBeenCalledTimes(2);
  });
});
describe('준비 끝과 열린 지역 확인 (소개 준비 연결 설계)', () => {
  const T0 = new Date('2026-10-11T03:00:00Z');
  const at = (ms: number) => new Date(T0.getTime() + ms);

  async function started() {
    const ctx = setup();
    await ctx.service.start('u1', T0);
    return ctx;
  }

  it('준비 끝 말이 없으면 상태의 introReady 는 false', async () => {
    const { service } = await started();
    expect((await service.status('u1', at(10))).introReady).toBe(false);
  });

  it('준비 끝 말이 있으면 상태와 보낸 결과의 introReady 가 true', async () => {
    const { db, service } = await started();
    db.galpiStates[0].knownAt = at(4);
    await db.galpiMessage.create({ data: { userId: 'u1', sender: 'galpi', content: '준비 끝', quickReply: { type: 'intro_ready' }, createdAt: at(5) } });
    expect((await service.status('u1', at(10))).introReady).toBe(true);
    const sent = await service.send('u1', { text: '안녕', clientId: cid() }, at(20));
    expect(sent.status?.introReady).toBe(true);
  });

  it('열린 지역 카드가 최근 50줄 밖이면 첫 페이지에 함께 온다', async () => {
    const { db, service } = await started();
    const card = await db.galpiMessage.create({ data: { userId: 'u1', sender: 'galpi', content: '지역', quickReply: { type: 'meeting_area' }, createdAt: at(100) } });
    for (let i = 0; i < 60; i += 1) {
      await db.galpiMessage.create({ data: { userId: 'u1', sender: i % 2 ? 'galpi' : 'user', content: `말 ${i}`, createdAt: at(200 + i) } });
    }
    const first = await service.start('u1', at(1000));
    expect(first.messages[0].id).toBe(card.id);
    expect(first.messages).toHaveLength(51);
    const history = await service.history('u1', {});
    expect(history.messages[0].id).toBe(card.id);
  });

  it('답한 지역 카드는 따로 끼우지 않는다', async () => {
    const { db, service } = await started();
    await db.galpiMessage.create({ data: { userId: 'u1', sender: 'galpi', content: '지역', quickReply: { type: 'meeting_area' }, answeredKey: 'confirm', createdAt: at(100) } });
    for (let i = 0; i < 60; i += 1) {
      await db.galpiMessage.create({ data: { userId: 'u1', sender: 'user', content: `말 ${i}`, createdAt: at(200 + i) } });
    }
    const first = await service.history('u1', {});
    expect(first.messages).toHaveLength(50);
    expect(first.messages.some((m) => m.text === '지역')).toBe(false);
  });
});
