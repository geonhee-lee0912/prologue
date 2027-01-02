import { HttpStatus, Logger } from '@nestjs/common';
import { ErrorCode, GALPI_COPY, MEETING_COPY, MockLlmProvider, POLICY, type PushProvider } from '@prologue/shared';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { GalpiAccessService } from './access.service';
import { openThread } from './agent/thread';
import { EmptyOutsideFacts } from './agent/outside-facts';
import type { GateOverrides } from './agent/talk-gate';
import { ConversationService } from './conversation.service';
import type { KnownService } from './known.service';
import { GalpiNotifier } from './notifier';
import { PendingReplyService } from './pending-reply.service';
import { QuickReplyService } from './quick-reply.service';
import { FakePrisma, type FakeUserInput } from './testing/fake-prisma';
import type { IngestService } from './wiki/ingest.service';
import { WikiService } from './wiki/wiki.service';

const NOW = new Date('2026-10-11T03:00:00Z');

async function setup(user: Partial<FakeUserInput> = {}, gate: GateOverrides = {}) {
  const db = new FakePrisma();
  db.addUser({ id: 'u1', displayName: '지은', ...user });
  db.addUser({ id: 'u2' });
  await db.galpiState.create({ data: { userId: 'u1', userTurns: 5, unansweredProactive: 1 } });
  const known = { checkAndMarkKnown: vi.fn().mockResolvedValue(false) };
  const prisma = db as unknown as PrismaService;
  const access = new GalpiAccessService(prisma);
  const ingest = { runForUser: vi.fn().mockResolvedValue(undefined) } as unknown as IngestService;
  const conversation = new ConversationService(prisma, access, ingest, new EmptyOutsideFacts(), gate);
  const service = new QuickReplyService(prisma, access, known as unknown as KnownService, conversation);
  const ask = async (quickReply: Record<string, unknown>, userId = 'u1') =>
    (await db.galpiMessage.create({ data: { userId, sender: 'galpi', content: '물어볼게요', quickReply, createdAt: new Date(NOW.getTime() - 60_000) } })).id;
  return { db, known, service, ask, conversation, prisma, access };
}

/**
 * FakePrisma 의 $transaction 은 되돌리지 않는다. 진짜 DB 처럼 — 안에서는 복사본에 쓰고, 끝까지 가면 반영하고, 던지면 버린다.
 * 콜백에 넘긴 tx 가 아닌 바깥 클라이언트로 쓴 것은 트랜잭션에 묶이지 않는다. 호출이 하나일 때만 쓴다(행 잠금은 흉내 내지 않는다)
 * (known.service.spec.ts 의 같은 이름 도우미와 같다)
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

describe('버튼 답 (스펙 5.2·5.3)', () => {
  it('조건 정보를 편지에 적어도 된다고 하면 허락을 남기고, 내 답과 갈피 답을 돌려준다', async () => {
    const { db, service, ask } = await setup();
    const id = await ask({ type: 'condition_permission', fact: 'company' });
    const result = await service.answer('u1', id, 'allow', NOW);
    expect(result.messages.map((m) => [m.from, m.text])).toEqual([
      ['me', '적어도 돼요'],
      ['galpi', GALPI_COPY.conditionAck.allow],
    ]);
    // 값은 아직 몰라도 된다 — 서고 수집이 나중에 채운다
    expect(db.profileFacts[0]).toMatchObject({ userId: 'u1', key: 'company', value: null, letterAllowed: true });
    expect(db.galpiMessages.find((m) => m.id === id)?.answeredKey).toBe('allow');
  });

  it('서고에만 두겠다고 하면 편지에 적지 않고, 값은 그대로 둔다 (하드룰 8)', async () => {
    const { db, service, ask } = await setup();
    await db.profileFact.upsert({ where: { userId_key: { userId: 'u1', key: 'company' } }, create: { userId: 'u1', key: 'company', value: 'A사' }, update: {} });
    const id = await ask({ type: 'condition_permission', fact: 'company' });
    const result = await service.answer('u1', id, 'deny', NOW);
    expect(result.messages[1].text).toBe(GALPI_COPY.conditionAck.deny);
    expect(db.profileFacts[0]).toMatchObject({ value: 'A사', letterAllowed: false });
  });

  it('실용 정보를 남기고 알게 됨을 확인한다', async () => {
    const { db, known, service, ask } = await setup();
    const id = await ask({ type: 'practical', fact: 'smoking' });
    const result = await service.answer('u1', id, 'no', NOW);
    expect(result.messages.map((m) => m.text)).toEqual(['안 피워요', GALPI_COPY.practicalAck]);
    expect(db.profileFacts[0]).toMatchObject({ key: 'smoking', value: 'no' });
    expect(known.checkAndMarkKnown).toHaveBeenCalledWith('u1', NOW);
  });

  it('말을 놓자고 하면 반말로 바꾸고, 지금이 좋다고 하면 그대로 둔다', async () => {
    const first = await setup();
    const id = await first.ask({ type: 'speech_level' });
    expect((await first.service.answer('u1', id, 'casual', NOW)).messages[1].text).toBe(GALPI_COPY.speechAck.casual);
    expect(first.db.galpiStates[0].speechLevel).toBe('casual');

    const second = await setup();
    const id2 = await second.ask({ type: 'speech_level' });
    expect((await second.service.answer('u1', id2, 'keep', NOW)).messages[1].text).toBe(GALPI_COPY.speechAck.keep);
    expect(second.db.galpiStates[0].speechLevel).toBe('mixed');
  });

  it('버튼 답은 턴으로 세지 않지만, 돌아온 것으로 본다 (스펙 5.4·7장)', async () => {
    const { db, service, ask } = await setup();
    const id = await ask({ type: 'practical', fact: 'smoking' });
    await service.answer('u1', id, 'no', NOW);
    expect(db.galpiStates[0]).toMatchObject({ userTurns: 5, unansweredProactive: 0, lastUserMessageAt: NOW });
  });

  it('겹친 요청에서 버튼 답이 늦게 끝나도 마지막으로 말한 시각을 되돌리지 않는다 (PR 14 Codex P1)', async () => {
    const { db, service, ask } = await setup();
    const id = await ask({ type: 'practical', fact: 'smoking' });
    const newer = new Date(NOW.getTime() + 1_000);
    db.galpiStates[0].lastUserMessageAt = newer;
    await service.answer('u1', id, 'no', NOW);
    expect(db.galpiStates[0].lastUserMessageAt).toEqual(newer);
  });

  it('없는 선택지, 버튼 없는 말, 다른 사람의 말에는 답할 수 없다', async () => {
    const { db, service, ask } = await setup();
    const id = await ask({ type: 'practical', fact: 'smoking' });
    await expect(service.answer('u1', id, 'maybe', NOW)).rejects.toMatchObject({ code: ErrorCode.QUICK_REPLY_INVALID });
    const plain = (await db.galpiMessage.create({ data: { userId: 'u1', sender: 'galpi', content: '그렇구나' } })).id;
    await expect(service.answer('u1', plain, 'no', NOW)).rejects.toMatchObject({ code: ErrorCode.QUICK_REPLY_INVALID });
    const others = await ask({ type: 'practical', fact: 'smoking' }, 'u2');
    await expect(service.answer('u1', others, 'no', NOW)).rejects.toMatchObject({ code: ErrorCode.QUICK_REPLY_INVALID });
    expect(db.profileFacts).toHaveLength(0);
  });

  it('이미 답한 버튼에 다시 답하면 409 이고 아무것도 바뀌지 않는다 (리뷰 2)', async () => {
    const { db, service, ask } = await setup();
    const id = await ask({ type: 'practical', fact: 'smoking' });
    await service.answer('u1', id, 'no', NOW);
    await expect(service.answer('u1', id, 'yes', NOW)).rejects.toMatchObject({
      code: ErrorCode.QUICK_REPLY_INVALID,
      status: HttpStatus.CONFLICT,
    });
    expect(db.profileFacts[0].value).toBe('no');
    expect(db.galpiMessages).toHaveLength(3);
  });

  it('동시에 두 번 눌러도 한 번만 받는다 (리뷰 2)', async () => {
    const { db, service, ask } = await setup();
    const id = await ask({ type: 'practical', fact: 'smoking' });
    const results = await Promise.allSettled([service.answer('u1', id, 'no', NOW), service.answer('u1', id, 'yes', NOW)]);
    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect(db.profileFacts).toHaveLength(1);
    expect(db.galpiMessages).toHaveLength(3);
  });

  it('동의가 없으면 답할 수 없다', async () => {
    const { service, ask } = await setup({ consents: [] });
    const id = await ask({ type: 'practical', fact: 'smoking' });
    await expect(service.answer('u1', id, 'no', NOW)).rejects.toMatchObject({ code: ErrorCode.AI_CONSENT_REQUIRED });
  });
});

describe('버튼 답 — 한꺼번에 적고, 알게 됨 확인을 기다리지 않는다 (리뷰 2)', () => {
  // 알게 됨 확인이 실패하는 시험은 경고 로그를 남긴다 — 출력에 섞이지 않게 막고, 무엇을 남겼는지 확인한다
  let warn: MockInstance<Logger['warn']>;

  beforeEach(() => {
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    warn.mockRestore();
  });

  it('구독 이야기의 차지와 쉬는 기간은 한 트랜잭션이다 — 쉬는 기간 저장이 실패하면 차지도 되돌아가 다시 누를 수 있다 (PR 14 Codex 8차 P2)', async () => {
    const { db, service, ask } = await setup();
    const id = await ask({ type: 'membership_pitch' });
    let failed = false;
    const failOnce = <T extends { galpiState: FakePrisma['galpiState'] }>(client: T) => {
      const update = client.galpiState.update.bind(client.galpiState);
      client.galpiState.update = (async (args: Parameters<typeof update>[0]) => {
        if (!failed && (args.data as { pitchRestUntil?: unknown }).pitchRestUntil) {
          failed = true;
          throw new Error('db down');
        }
        return update(args);
      }) as typeof update;
    };
    // 트랜잭션 밖에서 쓰든 안에서 쓰든 쉬는 기간 저장이 한 번 실패한다
    failOnce(db);
    realTransactions(db, (tx) => failOnce(tx));

    await expect(service.answer('u1', id, 'later', NOW)).rejects.toThrow('db down');
    expect(db.galpiMessages.find((m) => m.id === id)?.answeredKey).toBeNull();
    await service.answer('u1', id, 'later', NOW);
    expect(db.galpiStates[0].pitchRestUntil).toEqual(new Date(NOW.getTime() + POLICY.membership.pitchRestDays.later * 86_400_000));
  });

  it('차지한 것, 남긴 사실, 내 답, 상태, 갈피의 답은 한 트랜잭션이다 — 도중에 실패하면 모두 되돌아가고, 다시 눌러 답할 수 있다', async () => {
    const { db, known, service, ask } = await setup();
    const id = await ask({ type: 'practical', fact: 'smoking' });
    realTransactions(db, (tx) => {
      // 마지막 단계(갈피의 답)에서 실패한다 — 앞의 쓰기가 하나라도 트랜잭션 밖이면 남는다
      const create = tx.galpiMessage.create;
      let calls = 0;
      tx.galpiMessage.create = async (args) => {
        calls += 1;
        if (calls === 2) throw new Error('db down');
        return create(args);
      };
    });

    await expect(service.answer('u1', id, 'no', NOW)).rejects.toThrow('db down');
    expect(db.galpiMessages).toHaveLength(1);
    expect(db.galpiMessages[0].answeredKey).toBeNull();
    expect(db.profileFacts).toHaveLength(0);
    expect(db.galpiStates[0]).toMatchObject({ unansweredProactive: 1, lastUserMessageAt: null });
    // 적히지 않은 답에 알게 됨을 보지 않는다
    expect(known.checkAndMarkKnown).not.toHaveBeenCalled();

    realTransactions(db, () => undefined);
    const retry = await service.answer('u1', id, 'no', NOW);
    expect(retry.messages.map((m) => m.text)).toEqual(['안 피워요', GALPI_COPY.practicalAck]);
    expect(db.galpiMessages).toHaveLength(3);
    expect(db.profileFacts).toMatchObject([{ key: 'smoking', value: 'no' }]);
  });

  it('내 답은 now, 갈피의 답은 now+1 에 놓인다 — 첫 리포트 알림(now+2)이 그 뒤에 온다', async () => {
    const { service, ask } = await setup();
    const id = await ask({ type: 'practical', fact: 'smoking' });
    const result = await service.answer('u1', id, 'no', NOW);
    expect(result.messages.map((m) => m.at)).toEqual([NOW.toISOString(), new Date(NOW.getTime() + 1).toISOString()]);
  });

  it('실용 정보가 아닌 버튼 답은 알게 됨을 다시 보지 않는다', async () => {
    const { known, service, ask } = await setup();
    await service.answer('u1', await ask({ type: 'condition_permission', fact: 'company' }), 'allow', NOW);
    await service.answer('u1', await ask({ type: 'speech_level' }), 'keep', NOW);
    expect(known.checkAndMarkKnown).not.toHaveBeenCalled();
  });

  it('알게 됨 확인이 끝나기를 기다리지 않는다 — 첫 리포트는 오래 걸린다', async () => {
    const { known, service, ask } = await setup();
    // 끝나지 않는 확인. 기다린다면 이 시험은 끝나지 않는다
    known.checkAndMarkKnown.mockReturnValue(new Promise(() => undefined));
    const id = await ask({ type: 'practical', fact: 'smoking' });
    const result = await service.answer('u1', id, 'no', NOW);
    expect(result.messages.map((m) => m.text)).toEqual(['안 피워요', GALPI_COPY.practicalAck]);
  });

  it('알게 됨 확인이 실패해도 답은 그대로 돌려주고, 로그에는 사용자 ID 만 남긴다', async () => {
    const { db, known, service, ask } = await setup();
    known.checkAndMarkKnown.mockRejectedValue(new Error('지은의 연봉 편지'));
    const id = await ask({ type: 'practical', fact: 'smoking' });
    const result = await service.answer('u1', id, 'no', NOW);
    expect(result.messages.map((m) => m.text)).toEqual(['안 피워요', GALPI_COPY.practicalAck]);
    expect(db.profileFacts).toMatchObject([{ key: 'smoking', value: 'no' }]);
    await vi.waitFor(() => expect(warn).toHaveBeenCalledTimes(1));
    expect(warn.mock.calls[0]).toEqual(['known check failed user=u1']);
  });
});

describe('버튼 답의 저장 순서 (PR 14 Codex 7차 P2)', () => {
  it('요청이 늦게 처리돼 더 나중 말이 이미 있으면 내 답과 갈피 답은 그 뒤에 놓인다', async () => {
    const { db, service, ask } = await setup();
    const id = await ask({ type: 'speech_level' });
    const later = await db.galpiMessage.create({ data: { userId: 'u1', sender: 'user', content: '오늘 비 와요', createdAt: new Date(NOW.getTime() + 5_000) } });
    const result = await service.answer('u1', id, 'keep', NOW);
    for (const m of result.messages) expect(new Date(m.at).getTime()).toBeGreaterThan(later.createdAt.getTime());
  });
});

describe('답을 기다리는 동안 누른 고정 버튼 (PR 14 Codex 6차 P2)', () => {
  it('기준점(answeredThrough)이 없던 계정도, 기다리는 동안 버튼을 눌러 갈피 확인 답이 생겨도 앞서 보낸 말에 답한다', async () => {
    const { service, ask, conversation, prisma, access } = await setup();
    const id = await ask({ type: 'speech_level' });
    await conversation.send('u1', { text: '오늘 회사에서 발표했어요', clientId: 'c-1' }, NOW);
    await service.answer('u1', id, 'keep', new Date(NOW.getTime() + 10_000));
    const llm = new MockLlmProvider({
      responses: [JSON.stringify({ messages: [{ text: '발표 어땠어요?', expression: 'curious' }], quickReply: null, signals: { userUsedCasual: false, crisis: 'none' } })],
    });
    const push: PushProvider = { send: async () => ({ id: 'p', status: 'ok' }) };
    const pending = new PendingReplyService(prisma, llm, access, new WikiService(prisma), new GalpiNotifier(prisma, push), new EmptyOutsideFacts(), {});
    expect(await pending.runDue(new Date(NOW.getTime() + 3_600_000), () => 0.5)).toBe(1);
    expect(llm.calls[0].messages.map((m) => m.content).join('\n')).toContain('오늘 회사에서 발표했어요');
  });
});

describe('선택지와 구독 이야기 버튼 (에이전트 설계 8·12장)', () => {
  const choice = { type: 'choice', options: [{ key: 'c1', label: '산책이요' }, { key: 'c2', label: '영화요' }] };
  const DAY = 86_400_000;

  it('선택지를 고르면 사용자 말로 저장하고 바로 답을 예약한다', async () => {
    const { db, service, ask } = await setup();
    const id = await ask(choice);
    const result = await service.answer('u1', id, 'c1', NOW);
    expect(result.messages.map((m) => [m.from, m.text])).toEqual([['me', '산책이요']]);
    expect(result.status).toEqual({ input: 'free', writing: true, introReady: false });
    expect(db.galpiMessages.find((m) => m.id === id)?.answeredKey).toBe('c1');
    expect(db.galpiStates[0]).toMatchObject({ replyTier: 'now', replyDueAt: NOW, replyChoiceAnswer: true, userTurns: 6 });
  });

  it('"직접 말할래요"는 답만 표시하고 말을 남기지 않는다', async () => {
    const { db, service, ask } = await setup();
    const id = await ask(choice);
    await expect(service.answer('u1', id, 'own', NOW)).resolves.toEqual({ messages: [] });
    expect(db.galpiMessages.find((m) => m.id === id)?.answeredKey).toBe('own');
    expect(db.galpiMessages.filter((m) => m.sender === 'user')).toHaveLength(0);
    expect(db.galpiStates[0].replyDueAt).toBeNull();
  });

  it('선택지는 한 번만 고를 수 있다', async () => {
    const { service, ask } = await setup();
    const id = await ask(choice);
    await service.answer('u1', id, 'c1', NOW);
    await expect(service.answer('u1', id, 'c2', NOW)).rejects.toMatchObject({ code: ErrorCode.QUICK_REPLY_INVALID });
  });

  it('답을 저장한 뒤 화면용 조회가 실패해도 차지를 되돌리지 않는다 — 다시 눌러도 답이 두 번 남지 않는다 (PR 14 Codex 5차 P2)', async () => {
    const { db, service, ask } = await setup();
    const id = await ask(choice);
    const read = db.user.findUnique.bind(db.user);
    let fail = true;
    db.user.findUnique = (async (args: Parameters<typeof read>[0]) => {
      // 화면용 이름 조회(loadRenderContext)만 한 번 실패시킨다
      if (fail && (args as { select?: { profile?: unknown } }).select?.profile) {
        fail = false;
        throw new Error('db hiccup');
      }
      return read(args);
    }) as typeof db.user.findUnique;
    await expect(service.answer('u1', id, 'c1', NOW)).rejects.toThrow('db hiccup');
    await expect(service.answer('u1', id, 'c1', NOW)).rejects.toMatchObject({ code: ErrorCode.QUICK_REPLY_INVALID });
    expect(db.galpiMessages.filter((m) => m.sender === 'user' && m.content === '산책이요')).toHaveLength(1);
    expect(db.galpiMessages.find((m) => m.id === id)?.answeredKey).toBe('c1');
  });

  it('없는 key 는 거절한다', async () => {
    const { service, ask } = await setup();
    const id = await ask(choice);
    await expect(service.answer('u1', id, 'c3', NOW)).rejects.toMatchObject({ code: ErrorCode.QUICK_REPLY_INVALID });
  });

  it('횟수가 다 차서 거절되면 차지를 되돌린다', async () => {
    const { db, service, ask } = await setup({}, { gathering: false, limit: 1 });
    Object.assign(db.galpiStates[0], { knownAt: NOW, dayKey: '2026-10-11', dayFreeUsed: 1, threadOpener: null });
    const id = await ask(choice);
    await expect(service.answer('u1', id, 'c1', NOW)).rejects.toMatchObject({ code: ErrorCode.GALPI_DAILY_LIMIT });
    expect(db.galpiMessages.find((m) => m.id === id)?.answeredKey).toBeNull();
  });

  it('나중에는 7일, 한동안 묻지 마는 30일 동안 구독 이야기를 쉰다', async () => {
    const { db, service, ask } = await setup();
    const later = await ask({ type: 'membership_pitch' });
    await expect(service.answer('u1', later, 'later', NOW)).resolves.toEqual({ messages: [] });
    expect(db.galpiStates[0].pitchRestUntil).toEqual(new Date(NOW.getTime() + POLICY.membership.pitchRestDays.later * DAY));
    const mute = await ask({ type: 'membership_pitch' });
    await service.answer('u1', mute, 'mute', NOW);
    expect(db.galpiStates[0].pitchRestUntil).toEqual(new Date(NOW.getTime() + 30 * DAY));
    expect(db.galpiMessages.filter((m) => m.sender === 'user')).toHaveLength(0);
  });

  it('같이 다듬기는 차지만 한다 — 갈피의 답도 내 말도 남기지 않고, 두 번은 받지 않는다 (무시·노쇼·기다림 설계 6.4)', async () => {
    const { db, service, ask } = await setup();
    const id = await ask({ type: 'pass_help' });
    await expect(service.answer('u1', id, 'yes', NOW)).resolves.toEqual({ messages: [] });
    expect(db.galpiMessages.find((m) => m.id === id)?.answeredKey).toBe('yes');
    expect(db.galpiMessages.filter((m) => m.sender === 'user')).toHaveLength(0);
    await expect(service.answer('u1', id, 'no', NOW)).rejects.toMatchObject({ status: HttpStatus.CONFLICT });
  });

  describe('직접 적은 값 (가입 연결 설계 5.2)', () => {
    it('버튼 답(실용)도 같은 규칙 — 직접 적은 흡연은 두고 들은 값만', async () => {
      const { db, service, ask } = await setup();
      await db.profileFact.upsert({ where: { userId_key: { userId: 'u1', key: 'smoking' } }, create: { userId: 'u1', key: 'smoking', value: 'no', source: 'self' }, update: {} });
      const id = await ask({ type: 'practical', fact: 'smoking' });
      await service.answer('u1', id, 'yes', NOW);
      expect(db.profileFacts[0]).toMatchObject({ value: 'no', source: 'self', heardValue: 'yes' });
    });

    it('버튼 답(편지 허락)은 그대로 letterAllowed 를 쓴다', async () => {
      const { db, service, ask } = await setup();
      await db.profileFact.upsert({ where: { userId_key: { userId: 'u1', key: 'company' } }, create: { userId: 'u1', key: 'company', value: 'A사', source: 'self', letterAllowed: false }, update: {} });
      const id = await ask({ type: 'condition_permission', fact: 'company' });
      await service.answer('u1', id, 'allow', NOW);
      expect(db.profileFacts[0]).toMatchObject({ value: 'A사', source: 'self', letterAllowed: true });
    });
  });
});

describe('만날 지역 확인 (소개 준비 연결 설계)', () => {
  it('지역이 저장돼 있으면 내 답과 준비 끝 말을 넣는다', async () => {
    const { db, service, ask } = await setup({ meetingAreas: ['성수'] });
    const id = await ask({ type: 'meeting_area' });
    const result = await service.answer('u1', id, 'confirm', NOW);
    expect(result.messages.map((m) => [m.from, m.text])).toEqual([
      ['me', '이 지역이 좋아요'],
      ['galpi', GALPI_COPY.introReadyGathering],
    ]);
    expect(result.messages[1].quickReply).toMatchObject({ type: 'intro_ready', options: [] });
    expect(db.galpiMessages.find((m) => m.id === id)?.answeredKey).toBe('confirm');
  });

  it('지역이 비어 있으면 400 이고 다시 답할 수 있다', async () => {
    const { db, service, ask } = await setup({ meetingAreas: [] });
    const id = await ask({ type: 'meeting_area' });
    realTransactions(db, () => undefined);
    await expect(service.answer('u1', id, 'confirm', NOW)).rejects.toMatchObject({ code: ErrorCode.QUICK_REPLY_INVALID, status: HttpStatus.BAD_REQUEST });
    expect(db.galpiMessages.find((m) => m.id === id)?.answeredKey).toBeNull();
    expect(db.galpiMessages).toHaveLength(1);
  });

  it('두 번 답하면 두 번째는 409 이고 준비 끝 말은 한 번', async () => {
    const { db, service, ask } = await setup({ meetingAreas: ['성수'] });
    const id = await ask({ type: 'meeting_area' });
    const results = await Promise.allSettled([service.answer('u1', id, 'confirm', NOW), service.answer('u1', id, 'confirm', NOW)]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    const rejected = results.find((r) => r.status === 'rejected') as PromiseRejectedResult;
    expect(rejected.reason).toMatchObject({ status: HttpStatus.CONFLICT });
    expect(db.galpiMessages.filter((m) => (m.quickReply as { type?: string } | null)?.type === 'intro_ready')).toHaveLength(1);
  });

  it('준비 끝 말에는 답할 수 없다', async () => {
    const { service, ask } = await setup({ meetingAreas: ['성수'] });
    const id = await ask({ type: 'intro_ready' });
    await expect(service.answer('u1', id, 'confirm', NOW)).rejects.toMatchObject({ status: HttpStatus.BAD_REQUEST });
  });

  it('지역 확인은 알게 됨 검사를 부르지 않는다', async () => {
    const { known, service, ask } = await setup({ meetingAreas: ['성수'] });
    const id = await ask({ type: 'meeting_area' });
    await service.answer('u1', id, 'confirm', NOW);
    expect(known.checkAndMarkKnown).not.toHaveBeenCalled();
  });
});

describe('만난 다음 날 참석 답 (약속과 만남 설계 5장)', () => {
  const MEET = new Date('2026-10-10T10:00:00Z');
  const UNTIL = new Date('2026-10-12T15:00:00Z');
  async function attendance(venueId: string | null = 'onion-seongsu', intro: Record<string, unknown> = {}) {
    const ctx = await setup();
    const room = await ctx.db.introduction.create({ data: { userAId: 'u1', userBId: 'u2', sentAt: MEET, expiresAt: MEET, status: 'connected', ...intro } });
    const appt = await ctx.db.appointment.create({ data: { introductionId: room.id, proposerId: 'u2', clientId: 'p1', when: MEET, place: '카페', venueId, status: 'confirmed' } });
    for (const userId of ['u1', 'u2']) await ctx.db.appointmentSide.create({ data: { appointmentId: appt.id, userId, askedAt: MEET } });
    const id = await ctx.ask({ type: 'meeting_attendance', appointmentId: appt.id, until: UNTIL.toISOString() });
    return { ...ctx, appt, id };
  }
  const mine = (db: FakePrisma) => db.appointmentSides.find((s) => s.userId === 'u1')!;

  it.each(['met', 'postponed', 'notMet', 'noShow', 'declined'] as const)('%s — 내 참석 답만 남고 갈피가 정해진 말로 답한다', async (key) => {
    const { db, service, id } = await attendance();
    const result = await service.answer('u1', id, key, NOW);
    expect(result.messages.map((m) => [m.from, m.text])).toEqual([['me', MEETING_COPY.attendanceLabels[key]], ['galpi', MEETING_COPY.ack[key]]]);
    expect(mine(db)).toMatchObject({ attendance: key, answeredAt: NOW });
    expect(db.appointmentSides.find((s) => s.userId === 'u2')!.attendance).toBeNull();
  });

  it('보여 줄 때 버튼 다섯과 답 기한이 따라간다', async () => {
    const { conversation, id } = await attendance();
    const { messages } = await conversation.history('u1', {});
    expect(messages.find((m) => m.id === id)).toMatchObject({ quickReply: { type: 'meeting_attendance', until: UNTIL.toISOString(), answeredKey: null, appointmentId: expect.any(String) } });
  });

  it('만났어요 + 예시 장소면 장소 후기 자리가 생긴다 — 직접 적은 장소면 없다', async () => {
    const withVenue = await attendance();
    await withVenue.service.answer('u1', withVenue.id, 'met', NOW);
    expect(withVenue.db.verifiedVenueVisits).toEqual([expect.objectContaining({ reviewerId: 'u1', appointmentId: withVenue.appt.id, venueId: 'onion-seongsu', visitedAt: MEET, tags: [] })]);
    const typed = await attendance(null);
    await typed.service.answer('u1', typed.id, 'met', NOW);
    expect(typed.db.verifiedVenueVisits).toEqual([]);
  });

  it('한 번만 답하고, 기한이 지난 답은 기록하지 않는다', async () => {
    const { db, service, id } = await attendance();
    await service.answer('u1', id, 'met', NOW);
    await expect(service.answer('u1', id, 'noShow', NOW)).rejects.toMatchObject({ status: HttpStatus.CONFLICT });
    expect(mine(db).attendance).toBe('met');
    const late = await attendance();
    await expect(late.service.answer('u1', late.id, 'met', new Date(UNTIL.getTime() + 1))).rejects.toMatchObject({ response: { code: ErrorCode.QUICK_REPLY_INVALID } });
    expect(mine(late.db).attendance).toBeNull();
    expect(late.db.galpiMessages.find((m) => m.id === late.id)!.answeredKey).toBeNull();
  });

  it('오래 지나 답해도 이어지는 만남 이야기는 갈피가 연 대화다 — 하루 턴으로 세지 않는다 (설계 4-11·11장, 새 눈 리뷰 1)', async () => {
    const { db, service, id } = await attendance();
    const late = new Date(NOW.getTime() + 8 * 3_600_000);
    await service.answer('u1', id, 'met', late);
    const state = db.galpiStates.find((s) => s.userId === 'u1')!;
    expect(openThread(state, new Date(late.getTime() + 10 * 60_000))).toBe('galpi');
  });

  it('대화가 끝난 뒤에도 답을 받는다', async () => {
    const { db, service, id } = await attendance('onion-seongsu', { endedAt: MEET, endReason: 'polite', endedBy: 'u2' });
    await service.answer('u1', id, 'noShow', NOW);
    expect(mine(db).attendance).toBe('noShow');
  });
});
