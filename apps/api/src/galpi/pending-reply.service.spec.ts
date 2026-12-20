import { Logger } from '@nestjs/common';
import {
  ErrorCode,
  GALPI_COPY,
  GALPI_SKIP_TEXT,
  type GalpiTurnResultDto,
  type LlmProvider,
  MASKED_TEXT_DISPLAY,
  MockLlmProvider,
  POLICY,
  type PushMessage,
  type PushProvider,
  type PushSendResult,
} from '@prologue/shared';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { OpenAiLlmService } from '../infra/openai-llm.service';
import type { PrismaService } from '../prisma/prisma.service';
import { GalpiAccessService } from './access.service';
import { EmptyOutsideFacts, type OutsideFacts, type OutsideFactsSource } from './agent/outside-facts';
import type { GateOverrides } from './agent/talk-gate';
import { ConversationService } from './conversation.service';
import { GalpiNotifier } from './notifier';
import { saveGalpiLine } from './messages';
import { PendingReplyService } from './pending-reply.service';
import { MOVE_INSTRUCTIONS } from './prompt/move-instruction';
import { FakePrisma, type FakeUserInput } from './testing/fake-prisma';
import type { IngestService } from './wiki/ingest.service';
import { WikiService } from './wiki/wiki.service';

const NOW = new Date('2026-10-11T03:00:00Z');
const NORMAL = POLICY.galpi.agent.delayMs.normal;
const LEASE = POLICY.galpi.agent.replyLeaseMs;

function reply(text: string, extra: Record<string, unknown> = {}) {
  return JSON.stringify({ messages: [{ text, expression: 'curious' }], quickReply: null, signals: { userUsedCasual: false, crisis: 'none' }, ...extra });
}

/** 신호 몇 칸만 바꾼 답 */
function signalled(text: string, signals: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  return reply(text, { signals: { userUsedCasual: false, crisis: 'none', ...signals }, ...extra });
}

class RecordingPush implements PushProvider {
  readonly sent: PushMessage[] = [];

  async send(message: PushMessage): Promise<PushSendResult> {
    this.sent.push(message);
    return { id: 'p1', status: 'ok' };
  }
}

let seq = 0;
const cid = () => `c${(seq += 1)}`;

interface SetupOptions {
  user?: Partial<FakeUserInput>;
  llm?: LlmProvider;
  gate?: GateOverrides;
  facts?: Partial<OutsideFacts>;
}

function setup(responses: string[] = [], options: SetupOptions = {}) {
  const db = new FakePrisma();
  db.addUser({ id: 'u1', displayName: '지은', ...options.user });
  const llm = new MockLlmProvider({ responses });
  const provider = options.llm ?? llm;
  const prisma = db as unknown as PrismaService;
  const access = new GalpiAccessService(prisma);
  const wiki = new WikiService(prisma);
  const ingest = { runForUser: vi.fn().mockResolvedValue(undefined) };
  const facts: OutsideFactsSource = options.facts
    ? { forUser: async () => ({ member: null, trialActive: false, lastHardMomentAt: null, ...options.facts }) }
    : new EmptyOutsideFacts();
  const gate = options.gate ?? {};
  const conversation = new ConversationService(prisma, access, ingest as unknown as IngestService, facts, gate);
  const push = new RecordingPush();
  const pending = new PendingReplyService(prisma, provider, access, wiki, new GalpiNotifier(prisma, push), facts, gate);
  /**
   * 예전 send 처럼 [내 말, ...갈피 답] 을 돌려주는 대역 — 말을 보내고, 보통 텀이 지난 때 답을 만들고, 그 뒤에 온 말을 읽는다
   */
  const service = {
    start: (userId: string, at: Date) => conversation.start(userId, at),
    history: (userId: string, opts: { before?: string; after?: string; limit?: number }) => conversation.history(userId, opts),
    send: async (userId: string, input: { text: string; skipped?: boolean }, at: Date): Promise<GalpiTurnResultDto> => {
      const sent = await conversation.send(userId, { ...input, clientId: cid() }, at);
      await pending.runDue(new Date(at.getTime() + NORMAL), () => 0);
      const after = await conversation.history(userId, { after: sent.messages[0].id });
      return { messages: [sent.messages[0], ...after.messages] };
    },
  };
  return { db, llm, wiki, push, conversation, pending, service };
}

async function started(responses: string[] = [], user: Partial<FakeUserInput> = {}, llmOverride?: LlmProvider) {
  const ctx = setup(responses, { user, llm: llmOverride });
  await ctx.service.start('u1', NOW);
  return ctx;
}

/** 첫날 대화를 마친 사람 — 첫날 규칙(따라 묻기 기본) 밖의 수를 본다 */
async function pastFirstDay(responses: string[] = [], options: SetupOptions = {}) {
  const ctx = setup(responses, options);
  await ctx.service.start('u1', NOW);
  ctx.db.galpiStates[0].firstDayClosedAt = NOW;
  return ctx;
}

const later = (minutes: number) => new Date(NOW.getTime() + minutes * 60_000);
/** later(m) 에 보낸 말에 보통 텀 뒤 답한 때 */
const answeredAt = (minutes: number) => new Date(later(minutes).getTime() + NORMAL);

/** 임대·재예약 시각은 처리에 걸린 실제 시간만큼 늦을 수 있다 */
const near = (actual: Date | null | undefined, expected: Date) => {
  expect(actual).toBeInstanceOf(Date);
  expect((actual as Date).getTime() - expected.getTime()).toBeGreaterThanOrEqual(0);
  expect((actual as Date).getTime() - expected.getTime()).toBeLessThan(1_000);
};

/** 짝 없는 서로게이트가 없는 글 — DB 와 JSON 에서 깨지지 않는다 */
const wellFormed = (text: string) => !/\p{Surrogate}/u.test(text);

/** 이번 수 지시가 들어간 사용자별 프롬프트 */
const contextOf = (llm: MockLlmProvider, call = 0) => String(llm.calls[call].messages[1].content);

let warn: MockInstance<Logger['warn']>;

beforeEach(() => {
  warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});

afterEach(() => {
  warn.mockRestore();
});

const warned = () => warn.mock.calls.map((call) => String(call[0])).join('\n');

describe('때가 된 답 만들기 (에이전트 설계 13.2)', () => {
  it('때가 되지 않은 답은 만들지 않는다', async () => {
    const { conversation, pending, llm } = await pastFirstDay([reply('좋다.')]);
    await conversation.send('u1', { text: '퇴근하고 걸어요', clientId: cid() }, later(1));
    expect(await pending.runDue(new Date(later(1).getTime() + NORMAL - 1))).toBe(0);
    expect(llm.calls).toHaveLength(0);
  });

  it('때가 된 답을 만들고 대기를 지운다', async () => {
    const { conversation, pending, db } = await pastFirstDay([reply('좋다.')]);
    await conversation.send('u1', { text: '퇴근하고 걸어요', clientId: cid() }, later(1));
    expect(await pending.runDue(answeredAt(1))).toBe(1);
    expect(db.galpiStates[0]).toMatchObject({ replyDueAt: null, replyTier: null, replyChoiceAnswer: false });
    expect(db.galpiMessages.at(-1)).toMatchObject({ sender: 'galpi', content: '좋다.' });
    expect(await conversation.status('u1', answeredAt(1))).toMatchObject({ writing: false });
  });

  it('답을 기다리는 사이 쌓인 말은 최근 대화 한도를 넘어도 모두 프롬프트에 든다 (PR 14 Codex P2)', async () => {
    const { conversation, pending, llm } = await pastFirstDay([reply('많이 얘기했네.')]);
    const count = POLICY.galpi.historyWindow + 5;
    for (let i = 0; i < count; i += 1) {
      await conversation.send('u1', { text: `말-${i}-끝`, clientId: cid() }, new Date(later(1).getTime() + i * 100));
    }
    expect(await pending.runDue(answeredAt(1))).toBe(1);
    const prompt = llm.calls[0].messages.map((m) => m.content).join('\n');
    // 맨 앞 말이 빠진 채 답한 것으로 치면, 그 말에는 다음 답도 오지 않는다
    for (let i = 0; i < count; i += 1) expect(prompt).toContain(`말-${i}-끝`);
  });

  it('늦게 저장된 말은 이미 답한 구간 뒤에 놓여 다음 답에 든다 (PR 14 Codex 4차 P2)', async () => {
    // 짧은 말이라 선택지 수가 될 수 있다 — 선택지를 실어 모양 다시 묻기(shapeFor)가 끼지 않게 한다
    const opts = { choice: ['응', '아니'] };
    const { conversation, pending, llm } = await pastFirstDay([reply('그랬구나.', opts), reply('그것도 궁금해요.', opts)]);
    await conversation.send('u1', { text: '나중에 보낸 말', clientId: cid() }, later(2));
    expect(await pending.runDue(answeredAt(2))).toBe(1);
    // 먼저 시작했지만 지연돼 답이 끝난 뒤에야 저장된 요청 — 요청 시각(later(1))으로 적으면 답한 구간 안에 묻힌다
    await conversation.send('u1', { text: '먼저 보낸 말', clientId: cid() }, later(1));
    expect(await pending.runDue(later(3))).toBe(1);
    expect(llm.calls).toHaveLength(2);
    expect(llm.calls[1].messages.map((m) => m.content).join('\n')).toContain('먼저 보낸 말');
  });

  it('연달아 보낸 두 말에 답은 한 번이다', async () => {
    const { conversation, pending, llm } = await pastFirstDay([reply('그랬구나.', { choice: ['응', '아니'] })]);
    await conversation.send('u1', { text: '오늘', clientId: cid() }, later(1));
    await conversation.send('u1', { text: '비 왔어요', clientId: cid() }, new Date(later(1).getTime() + 1_000));
    expect(await pending.runDue(answeredAt(1))).toBe(1);
    expect(await pending.runDue(later(5))).toBe(0);
    expect(llm.calls).toHaveLength(1);
  });

  it('답을 만드는 사이 온 말은 다음 묶음으로 답한다', async () => {
    let conversation: ConversationService | undefined;
    let first = true;
    let laterId = '';
    const llm: LlmProvider = {
      complete: async () => {
        if (first) {
          first = false;
          const sent = await conversation?.send('u1', { text: '아 그리고 하나 더', clientId: cid() }, new Date(answeredAt(1).getTime() + 500));
          laterId = sent?.messages[0].id ?? '';
          return { content: reply('첫 답.'), inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 };
        }
        return { content: reply('둘째 답.'), inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 };
      },
    };
    const ctx = await pastFirstDay([], { llm });
    conversation = ctx.conversation;
    await ctx.conversation.send('u1', { text: '오늘 이야기', clientId: cid() }, later(1));
    await ctx.pending.runDue(answeredAt(1));
    near(ctx.db.galpiStates[0].replyDueAt, new Date(answeredAt(1).getTime() + NORMAL));
    // 앱은 마지막으로 받은 말(방금 보낸 말) 뒤를 조회한다 — 첫 답이 그 뒤에 놓여야 받는다
    expect((await ctx.conversation.history('u1', { after: laterId })).messages.map((m) => m.text)).toEqual(['첫 답.']);
    expect(await ctx.pending.runDue(new Date(answeredAt(1).getTime() + NORMAL + 1_000))).toBe(1);
    expect(ctx.db.galpiMessages.filter((m) => m.sender === 'galpi').slice(-2).map((m) => m.content)).toEqual(['첫 답.', '둘째 답.']);
    expect(ctx.db.galpiStates[0].replyDueAt).toBeNull();
  });

  it('답을 만드는 사이 온 말의 다음 묶음도 오늘 주고받은 수와 무료 횟수에 한 번 센다 (PR 14 Codex 9차 P2)', async () => {
    let conversation: ConversationService | undefined;
    let first = true;
    const llm: LlmProvider = {
      complete: async () => {
        if (first) {
          first = false;
          await conversation?.send('u1', { text: '아 그리고 하나 더', clientId: cid() }, new Date(answeredAt(1).getTime() + 500));
          await conversation?.send('u1', { text: '또 하나', clientId: cid() }, new Date(answeredAt(1).getTime() + 600));
        }
        return { content: reply('답.'), inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 };
      },
    };
    const ctx = await pastFirstDay([], { llm, gate: { gathering: false, limit: 5 } });
    Object.assign(ctx.db.galpiStates[0], { knownAt: later(-120), casualOfferedAt: NOW, limitAnnouncedAt: NOW });
    conversation = ctx.conversation;
    await ctx.conversation.send('u1', { text: '오늘 이야기', clientId: cid() }, later(1));
    expect(ctx.db.galpiStates[0]).toMatchObject({ dayBatches: 1, dayFreeUsed: 1 });
    await ctx.pending.runDue(answeredAt(1));
    // 생성 중 온 두 말은 한 묶음 — 한 번만 센다
    expect(ctx.db.galpiStates[0]).toMatchObject({ dayBatches: 2, dayFreeUsed: 2 });
    expect(await ctx.pending.runDue(new Date(answeredAt(1).getTime() + NORMAL + 1_000))).toBe(1);
    expect(ctx.db.galpiStates[0]).toMatchObject({ dayBatches: 2, dayFreeUsed: 2, replyDueAt: null });
  });

  it('묶음과 기록은 이번 묶음의 끝까지만 읽는다 — 아직 상태에 오르지 않은 말은 다음 묶음이다', async () => {
    const { conversation, pending, db, llm } = await pastFirstDay([reply('첫 답.'), reply('둘째 답.')]);
    await conversation.send('u1', { text: '오늘 이야기', clientId: cid() }, later(1));
    // 저장은 됐지만 상태(lastUserMessageAt)는 아직 갱신되지 않은 말 — 받는 요청이 두 문장 사이에 있다
    const midAt = new Date(later(1).getTime() + 100);
    await db.galpiMessage.create({ data: { userId: 'u1', sender: 'user', kind: 'text', content: '걸어오는 중인 말', createdAt: midAt } });
    expect(await pending.runDue(answeredAt(1))).toBe(1);
    expect(llm.calls[0].messages.map((m) => m.content).join('\n')).not.toContain('걸어오는 중인 말');
    // 받는 요청이 마저 끝난다 — 상태를 올리고, 기다리는 답이 없으니 예약한다
    Object.assign(db.galpiStates[0], { lastUserMessageAt: midAt, replyDueAt: answeredAt(2), replyTier: 'normal' });
    expect(await pending.runDue(answeredAt(2))).toBe(1);
    expect(llm.calls[1].messages.map((m) => m.content).join('\n')).toContain('걸어오는 중인 말');
  });

  it('답할 말이 없는 대기는 LLM 을 부르지 않고 지운다', async () => {
    const { conversation, pending, db, llm } = await pastFirstDay([reply('첫 답.'), reply('또 답.')]);
    await conversation.send('u1', { text: '오늘 이야기', clientId: cid() }, later(1));
    await pending.runDue(answeredAt(1));
    db.galpiStates[0].replyDueAt = answeredAt(3);
    expect(await pending.runDue(answeredAt(3))).toBe(0);
    expect(llm.calls).toHaveLength(1);
    expect(db.galpiStates[0].replyDueAt).toBeNull();
  });

  it('답을 만드는 사이 위기 말이 와서 대기가 거둬지면 만든 답은 버린다', async () => {
    let conversation: ConversationService | undefined;
    const llm: LlmProvider = {
      complete: async () => {
        await conversation?.send('u1', { text: '요즘 죽고 싶어요', clientId: cid() }, new Date(answeredAt(1).getTime() + 500));
        return { content: reply('보통 답.', { choice: ['산책', '음악'] }), inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 };
      },
    };
    const ctx = await pastFirstDay([], { llm });
    conversation = ctx.conversation;
    await ctx.conversation.send('u1', { text: '오늘 이야기', clientId: cid() }, later(1));
    expect(await ctx.pending.runDue(answeredAt(1))).toBe(0);
    const galpi = ctx.db.galpiMessages.filter((m) => m.sender === 'galpi').map((m) => m.content);
    expect(galpi).not.toContain('보통 답.');
    expect(galpi.at(-1)).toBe(GALPI_COPY.crisis.selfHarm);
    expect(ctx.db.galpiStates[0].replyDueAt).toBeNull();
  });

  it('여러 사람의 답은 동시에 만든다 — 한 사람의 느린 LLM 이 다른 사람을 막지 않는다', async () => {
    let inFlight = 0;
    let peak = 0;
    let open: () => void = () => undefined;
    const bothIn = new Promise<void>((resolve) => (open = resolve));
    const llm: LlmProvider = {
      complete: async () => {
        inFlight += 1;
        peak = Math.max(peak, inFlight);
        if (inFlight >= 2) open();
        await Promise.race([bothIn, new Promise((resolve) => setTimeout(resolve, 300))]);
        inFlight -= 1;
        return { content: reply('네.'), inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 };
      },
    };
    const ctx = await pastFirstDay([], { llm });
    ctx.db.addUser({ id: 'u2', displayName: '민수' });
    await ctx.conversation.start('u2', NOW);
    await ctx.conversation.send('u1', { text: '안녕', clientId: cid() }, later(1));
    await ctx.conversation.send('u2', { text: '안녕하세요', clientId: cid() }, later(1));
    expect(await ctx.pending.runDue(answeredAt(1))).toBe(2);
    expect(peak).toBe(2);
  });

  it('차지한 채 멈춘 답은 임대가 지나면 다시 만든다', async () => {
    const { conversation, pending, db } = await pastFirstDay([reply('다시 왔어요.')]);
    await conversation.send('u1', { text: '안녕', clientId: cid() }, later(1));
    const lease = new Date(answeredAt(1).getTime() + LEASE);
    db.galpiStates[0].replyDueAt = lease;
    expect(await pending.runDue(answeredAt(1))).toBe(0);
    expect(await pending.runDue(new Date(lease.getTime() + 1))).toBe(1);
    expect(db.galpiStates[0].replyDueAt).toBeNull();
  });

  it('다른 서버가 먼저 차지하면 건너뛴다', async () => {
    const { conversation, pending, llm } = await pastFirstDay([reply('한 번만.'), reply('두 번째.')]);
    await conversation.send('u1', { text: '안녕', clientId: cid() }, later(1));
    const made = await Promise.all([pending.runDue(answeredAt(1)), pending.runDue(answeredAt(1))]);
    expect(made.sort()).toEqual([0, 1]);
    expect(llm.calls).toHaveLength(1);
  });

  it('저장과 해제가 한 번에 일어난다 — 저장이 실패하면 말도 남지 않고 임대가 그대로다', async () => {
    const { conversation, pending, db } = await pastFirstDay([reply('못 남는 말.')]);
    await conversation.send('u1', { text: '안녕', clientId: cid() }, later(1));
    vi.spyOn(db.galpiMessage, 'create').mockRejectedValueOnce(new Error('db down 안녕'));
    expect(await pending.runDue(answeredAt(1))).toBe(0);
    expect(db.galpiMessages.at(-1)).toMatchObject({ sender: 'user', content: '안녕' });
    near(db.galpiStates[0].replyDueAt, new Date(answeredAt(1).getTime() + LEASE));
    expect(warned()).toContain('user=u1');
    expect(warned()).not.toContain('안녕');
  });

  it('수가 react 면 프롬프트에 반응만 지시가 들어간다', async () => {
    const { conversation, pending, db, llm } = await pastFirstDay([reply('그렇네요.')]);
    db.galpiStates[0].lastSignals = { closingWords: true };
    await conversation.send('u1', { text: 'ㅎㅎ 그렇네요', clientId: cid() }, later(1));
    await pending.runDue(answeredAt(1));
    expect(contextOf(llm)).toContain(`[이번 수] ${MOVE_INSTRUCTIONS.react}`);
    expect(db.galpiStates[0]).toMatchObject({ galpiQuestionStreak: 0, followUpCount: 0 });
  });

  it('반응 수인데 질문하면 한 번 다시 쓰게 한다 (실제 평가 12-13)', async () => {
    const { conversation, pending, db, llm } = await pastFirstDay([reply('그렇네요. 오늘은 뭐 했어요?'), reply('그렇네요.')]);
    db.galpiStates[0].lastSignals = { closingWords: true };
    await conversation.send('u1', { text: 'ㅎㅎ 그렇네요', clientId: cid() }, later(1));
    await pending.runDue(answeredAt(1));
    expect(llm.calls).toHaveLength(2);
    expect(db.galpiMessages.at(-1)?.content).toBe('그렇네요.');
  });

  it('선택지 수인데 선택지를 안 내면 한 번 다시 쓰게 해 버튼을 붙인다 (실제 평가 12-13)', async () => {
    const { conversation, pending, db, llm } = await pastFirstDay([reply('주말엔 뭐 해요?'), reply('주말엔 뭐 해요?', { choice: ['산책', '영화'] })]);
    await conversation.send('u1', { text: '네', clientId: cid() }, later(1));
    await conversation.send('u1', { text: '응', clientId: cid() }, later(1));
    await pending.runDue(answeredAt(1));
    expect(contextOf(llm)).toContain(`[이번 수] ${MOVE_INSTRUCTIONS.choice}`);
    expect(llm.calls).toHaveLength(2);
    expect(db.galpiMessages.at(-1)?.quickReply).toMatchObject({ type: 'choice' });
  });

  it('민감한 이야기 직후에는 반응만 한다', async () => {
    const { conversation, pending, llm } = await pastFirstDay([reply('말해 줘서 고마워요.')]);
    await conversation.send('u1', { text: '사실 우울증이 있어요', clientId: cid() }, later(1));
    await pending.runDue(answeredAt(1));
    expect(contextOf(llm)).toContain(`[이번 수] ${MOVE_INSTRUCTIONS.react}`);
  });

  it('선택지 수에서 모델이 낸 선택지는 버튼으로 붙고, 다른 수에서는 버린다', async () => {
    const withChoice = (text: string) => reply(text, { choice: ['산책', '영화'] });
    const { conversation, pending, db, llm } = await pastFirstDay([withChoice('주말엔 뭐 해요?'), withChoice('그건 어땠어요?')]);
    await conversation.send('u1', { text: '네', clientId: cid() }, later(1));
    await conversation.send('u1', { text: '응', clientId: cid() }, later(1));
    await pending.runDue(answeredAt(1));
    expect(contextOf(llm)).toContain(`[이번 수] ${MOVE_INSTRUCTIONS.choice}`);
    expect(db.galpiMessages.at(-1)?.quickReply).toEqual({ type: 'choice', options: [{ key: 'c1', label: '산책' }, { key: 'c2', label: '영화' }] });
    expect(db.galpiStates[0].turnsSinceChoice).toBe(0);

    await conversation.send('u1', { text: '오늘은 퇴근하고 한강까지 걸었어요', clientId: cid() }, later(2));
    await pending.runDue(answeredAt(2));
    expect(contextOf(llm, 1)).toContain(`[이번 수] ${MOVE_INSTRUCTIONS.follow}`);
    expect(db.galpiMessages.at(-1)?.quickReply ?? null).toBeNull();
    expect(db.galpiStates[0].turnsSinceChoice).toBe(1);
  });

  it('모델이 읽은 신호는 다음 턴의 수에 쓴다', async () => {
    const { conversation, pending, db, llm } = await pastFirstDay([signalled('그랬구나.', { opened: true }), reply('더 들려줘요.')]);
    await conversation.send('u1', { text: '사실 요즘 좀 외로워요', clientId: cid() }, later(1));
    await pending.runDue(answeredAt(1));
    expect(db.galpiStates[0].lastSignals).toMatchObject({ opened: true });
    await conversation.send('u1', { text: '응', clientId: cid() }, later(2));
    await pending.runDue(answeredAt(2));
    expect(contextOf(llm, 1)).toContain(`[이번 수] ${MOVE_INSTRUCTIONS.follow}`);
  });

  it('늦게 답하면 바쁜 이유가 프롬프트에 들어가고 알림이 간다', async () => {
    const { conversation, pending, db, llm, push } = await pastFirstDay([reply('늦어서 미안해요.')]);
    await db.pushToken.upsert({ where: { userId: 'u1' }, create: { userId: 'u1', token: 'ExponentPushToken[abc]' }, update: {} });
    // 한국 시간 0시 30분 — 밤늦은 시간이라 몇 분 뒤에 답한다
    const lateNight = new Date('2026-10-11T15:30:00Z');
    await conversation.send('u1', { text: '아직 안 자요', clientId: cid() }, lateNight, () => 0);
    expect(db.galpiStates[0]).toMatchObject({ replyTier: 'long', replyDueAt: new Date(lateNight.getTime() + POLICY.galpi.agent.delayMs.longMin) });
    expect(await pending.runDue(new Date(lateNight.getTime() + POLICY.galpi.agent.delayMs.longMin), () => 0)).toBe(1);
    expect(contextOf(llm)).toContain(GALPI_COPY.busyReasons[0]);
    expect(push.sent).toEqual([{ to: 'ExponentPushToken[abc]', title: '갈피', body: '늦어서 미안해요.', data: { screen: 'galpi' } }]);
  });

  it('보통 텀은 알림을 보내지 않는다', async () => {
    const { conversation, pending, db, llm, push } = await pastFirstDay([reply('좋다.')]);
    await db.pushToken.upsert({ where: { userId: 'u1' }, create: { userId: 'u1', token: 'ExponentPushToken[abc]' }, update: {} });
    await conversation.send('u1', { text: '안녕', clientId: cid() }, later(1));
    await pending.runDue(answeredAt(1));
    expect(push.sent).toEqual([]);
    expect(contextOf(llm)).not.toContain('[늦은 답]');
  });

  it('일정을 저장하고 출처는 묶음의 마지막 말이다', async () => {
    const schedules = [{ what: '면접', from: '2026-10-13', to: '2026-10-13' }];
    const { conversation, pending, db } = await pastFirstDay([signalled('잘 될 거예요.', { schedules }), signalled('또 응원해요.', { schedules })]);
    await conversation.send('u1', { text: '저 다음 주에', clientId: cid() }, later(1));
    const last = await conversation.send('u1', { text: '화요일에 면접 있어요', clientId: cid() }, later(1));
    await pending.runDue(answeredAt(1));
    expect(db.galpiSchedules).toHaveLength(1);
    expect(db.galpiSchedules[0]).toMatchObject({
      userId: 'u1',
      what: '면접',
      dueFrom: new Date('2026-10-13T00:00:00Z'),
      dueTo: new Date('2026-10-13T00:00:00Z'),
      askedAt: null,
      sourceMessageId: last.messages[0].id,
    });
    // 같은 일정을 또 읽어도 하나만 남는다
    await conversation.send('u1', { text: '떨려요', clientId: cid() }, later(2));
    await pending.runDue(answeredAt(2));
    expect(db.galpiSchedules).toHaveLength(1);
  });

  it('묶음의 말이 여럿이면 번호를 붙여 보이고, 모델이 알린 번호의 말을 일정 출처로 잇는다 (PR 14 Codex 3차 P2)', async () => {
    const schedules = [{ what: '면접', from: '2026-10-13', to: '2026-10-13', msg: 1 }];
    const { conversation, pending, db, llm } = await pastFirstDay([signalled('잘 될 거예요.', { schedules })]);
    const first = await conversation.send('u1', { text: '화요일에 면접 있어요', clientId: cid() }, later(1));
    await conversation.send('u1', { text: '오늘 비 오네요', clientId: cid() }, new Date(later(1).getTime() + 1_000));
    await pending.runDue(answeredAt(1));
    const prompt = llm.calls[0].messages.map((m) => m.content).join('\n');
    expect(prompt).toContain('(1) 화요일에 면접 있어요');
    expect(prompt).toContain('(2) 오늘 비 오네요');
    // 서고에서 출처 말을 지우면 일정도 함께 지워져야 한다 — 마지막 말에 이으면 남는다
    expect(db.galpiSchedules[0]).toMatchObject({ what: '면접', sourceMessageId: first.messages[0].id });
  });

  it('번호가 묶음 밖이면 마지막 말을 출처로 잇고, 말이 하나면 번호를 붙이지 않는다', async () => {
    const schedules = [{ what: '면접', from: '2026-10-13', to: '2026-10-13', msg: 5 }];
    const opts = { choice: ['응', '아니'] };
    const { conversation, pending, db, llm } = await pastFirstDay([signalled('잘 될 거예요.', { schedules }, opts), reply('그렇구나.', opts)]);
    await conversation.send('u1', { text: '화요일에', clientId: cid() }, later(1));
    const last = await conversation.send('u1', { text: '면접 있어요', clientId: cid() }, new Date(later(1).getTime() + 1_000));
    await pending.runDue(answeredAt(1));
    expect(db.galpiSchedules[0]).toMatchObject({ sourceMessageId: last.messages[0].id });
    await conversation.send('u1', { text: '혼자 왔어요', clientId: cid() }, later(5));
    await pending.runDue(answeredAt(5));
    const prompt = llm.calls[1].messages.map((m) => m.content).join('\n');
    expect(prompt).toContain('혼자 왔어요');
    expect(prompt).not.toContain('(1) 혼자 왔어요');
  });

  it('LLM 이 실패하면 대체 문장으로 답하고 대기를 지운다', async () => {
    const failing: LlmProvider = { complete: () => Promise.reject(new Error('llm down')) };
    const { conversation, pending, db } = await pastFirstDay([], { llm: failing });
    await conversation.send('u1', { text: '안녕', clientId: cid() }, later(1));
    expect(await pending.runDue(answeredAt(1))).toBe(1);
    expect(db.galpiMessages.at(-1)).toMatchObject({ sender: 'galpi', content: GALPI_COPY.fallback });
    expect(db.galpiStates[0].replyDueAt).toBeNull();
  });

  it('동의를 철회한 사람의 답은 만들지 않고 대기를 지운다', async () => {
    const { conversation, pending, db, llm } = await pastFirstDay([reply('좋다.')]);
    await conversation.send('u1', { text: '안녕', clientId: cid() }, later(1));
    db.users[0].consents.push({ consentType: 'sensitive_info', agreed: false, agreedAt: new Date('2026-10-05T00:00:00Z') });
    expect(await pending.runDue(answeredAt(1))).toBe(0);
    expect(llm.calls).toHaveLength(0);
    expect(db.galpiStates[0].replyDueAt).toBeNull();
  });
});

describe('첫날 (에이전트 설계 6장)', () => {
  it('첫 만남부터 정해진 시간이 지나면 맛보기 한 줄로 맺는다', async () => {
    const { conversation, pending, db, llm } = await started([reply('오늘 고마웠어요.')]);
    const at = later(POLICY.galpi.agent.firstDayCloseAfterMinutes);
    await conversation.send('u1', { text: '퇴근하고 걸어요', clientId: cid() }, at);
    await pending.runDue(new Date(at.getTime() + NORMAL));
    expect(contextOf(llm)).toContain(`[이번 수] ${MOVE_INSTRUCTIONS.close}`);
    expect(contextOf(llm)).toContain('[첫날 맺기]');
    expect(db.galpiStates[0]).toMatchObject({ firstDayClosedAt: new Date(at.getTime() + NORMAL), threadOpener: null });
  });
});

describe('무료 하루 횟수와 구독 이야기 (에이전트 설계 9·12장)', () => {
  const limited = { gate: { gathering: false, limit: 1 } };

  it('다 찬 대화를 맺을 때 담백한 안내를 붙인다', async () => {
    const { conversation, pending, db, llm } = await pastFirstDay([reply('오늘 이야기 고마워요.')], limited);
    Object.assign(db.galpiStates[0], { knownAt: later(-120), limitAnnouncedAt: NOW, casualOfferedAt: NOW });
    const sent = await conversation.send('u1', { text: '오늘 회사에서 있었던 일 말해 줄게요', clientId: cid() }, later(1));
    await pending.runDue(answeredAt(1));
    expect(contextOf(llm)).toContain(`[이번 수] ${MOVE_INSTRUCTIONS.close}`);
    expect(contextOf(llm)).toContain('[오늘은 여기까지]');
    const after = await conversation.history('u1', { after: sent.messages[0].id });
    expect(after.messages.map((m) => m.text)).toEqual(['오늘 이야기 고마워요.', GALPI_COPY.dailyLimitClose]);
    expect(db.galpiStates[0].threadOpener).toBeNull();
    await expect(conversation.send('u1', { text: '하나만 더요', clientId: cid() }, later(3))).rejects.toMatchObject({ code: ErrorCode.GALPI_DAILY_LIMIT });
  });

  it('무료 사용자면 맺은 뒤 구독 이야기를 한 번 이어 붙인다 — 필요한 순간', async () => {
    const { conversation, pending, db } = await pastFirstDay([reply('오늘 이야기 고마워요.')], { ...limited, facts: { member: false } });
    Object.assign(db.galpiStates[0], { knownAt: later(-120), limitAnnouncedAt: NOW, casualOfferedAt: NOW });
    const sent = await conversation.send('u1', { text: '오늘 회사에서 있었던 일 말해 줄게요', clientId: cid() }, later(1));
    await pending.runDue(answeredAt(1));
    const after = await conversation.history('u1', { after: sent.messages[0].id });
    expect(after.messages.map((m) => m.text)).toEqual(['오늘 이야기 고마워요.', GALPI_COPY.dailyLimitClose, GALPI_COPY.limitPitch]);
    expect(db.galpiMessages.at(-1)?.quickReply).toEqual({ type: 'membership_pitch' });
    near(db.galpiStates[0].pitchLastAt, answeredAt(1));
  });

  it('다 찼어도 이야기 중이면 맺지 않고 따라 묻는다', async () => {
    const { conversation, pending, db, llm } = await pastFirstDay([reply('그래서요?')], limited);
    Object.assign(db.galpiStates[0], { knownAt: later(-120), limitAnnouncedAt: NOW, casualOfferedAt: NOW, lastSignals: { opened: true } });
    await conversation.send('u1', { text: '그때 정말 속상했거든요', clientId: cid() }, later(1));
    await pending.runDue(answeredAt(1));
    expect(contextOf(llm)).toContain(`[이번 수] ${MOVE_INSTRUCTIONS.follow}`);
    expect(db.galpiMessages.some((m) => m.content === GALPI_COPY.dailyLimitClose)).toBe(false);
  });

  it('횟수가 처음 적용되면 한 번 알린다', async () => {
    const { conversation, pending, db } = await pastFirstDay([reply('좋다.'), reply('또 좋다.')], { gate: { gathering: false, limit: 5 } });
    Object.assign(db.galpiStates[0], { knownAt: later(-120), casualOfferedAt: NOW });
    await conversation.send('u1', { text: '안녕', clientId: cid() }, later(1));
    await pending.runDue(answeredAt(1));
    expect(db.galpiMessages.filter((m) => m.content === GALPI_COPY.dailyLimitAnnounce)).toHaveLength(1);
    near(db.galpiStates[0].limitAnnouncedAt, answeredAt(1));
    await conversation.send('u1', { text: '또 왔어요', clientId: cid() }, later(2));
    await pending.runDue(answeredAt(2));
    expect(db.galpiMessages.filter((m) => m.content === GALPI_COPY.dailyLimitAnnounce)).toHaveLength(1);
  });

  it('무료 사용자에게 때가 되면 구독 이야기를 꺼내고 버튼을 붙인다', async () => {
    const { conversation, pending, db, llm } = await pastFirstDay([reply('그렇구나. 구독하면 언제든 먼저 말 걸 수 있어요.')], {
      gate: { gathering: false, limit: null },
      facts: { member: false },
    });
    Object.assign(db.galpiStates[0], { knownAt: later(-120), casualOfferedAt: NOW });
    await conversation.send('u1', { text: '응', clientId: cid() }, later(1));
    await pending.runDue(answeredAt(1));
    expect(contextOf(llm)).toContain(`[이번 수] ${MOVE_INSTRUCTIONS.pitch}`);
    expect(db.galpiMessages.at(-1)?.quickReply).toEqual({ type: 'membership_pitch' });
    near(db.galpiStates[0].pitchLastAt, answeredAt(1));
  });

  it('모이는 기간에는 구독 이야기 버튼이 붙지 않는다', async () => {
    const { conversation, pending, db, llm } = await pastFirstDay([reply('그렇구나.')], { gate: { gathering: true, limit: 1 }, facts: { member: false } });
    Object.assign(db.galpiStates[0], { knownAt: later(-120), casualOfferedAt: NOW });
    await conversation.send('u1', { text: '응', clientId: cid() }, later(1));
    await pending.runDue(answeredAt(1));
    expect(contextOf(llm)).not.toContain(MOVE_INSTRUCTIONS.pitch);
    expect(db.galpiMessages.some((m) => (m.quickReply as { type?: string } | null)?.type === 'membership_pitch')).toBe(false);
    expect(db.galpiMessages.some((m) => m.content === GALPI_COPY.dailyLimitAnnounce)).toBe(false);
  });
});

describe('말 주고받기', () => {
  it('내 말은 연락처를 지우고 민감정보를 가려 저장하고, 갈피 답을 돌려준다', async () => {
    const { db, llm, service } = await started([reply('말해 줘서 고마워요. 이 이야기는 편지에 담지 않아요.')]);
    const result = await service.send('u1', { text: '제 번호는 010-1234-5678 이고 우울증이 있어요' }, later(1));

    const saved = db.galpiMessages.find((m) => m.sender === 'user');
    expect(saved).toMatchObject({ content: '제 번호는 [연락처] 이고 [민감정보:건강]이 있어요', sensitiveCategories: ['HEALTH'] });
    expect(result.messages[0]).toMatchObject({ from: 'me', text: `제 번호는 [연락처] 이고 ${MASKED_TEXT_DISPLAY}이 있어요` });
    expect(result.messages[1]).toMatchObject({ from: 'galpi', text: '말해 줘서 고마워요. 이 이야기는 편지에 담지 않아요.', expression: 'curious' });
    expect(llm.calls[0].messages[1].content).toContain('방금 민감한 이야기가 나왔다');
  });

  it('LLM 에 가는 대화는 가명처리되어 있다', async () => {
    const { llm, service } = await started([reply('오, 좋다.')]);
    await service.send('u1', { text: '저는 지은이고 퇴근하고 걸어요' }, later(1));
    const last = llm.calls[0].messages[llm.calls[0].messages.length - 1];
    expect(last).toEqual({ role: 'user', content: '저는 [이름]이고 퇴근하고 걸어요' });
    expect(llm.calls[0]).toMatchObject({ purpose: 'reply', userId: 'u1', responseFormat: 'json' });
  });



  it('갈피가 위험을 알아채면 답 뒤에 안전 안내를 붙이고 버튼은 버린다', async () => {
    const { service } = await started([
      reply('많이 무서웠겠어요.', { signals: { userUsedCasual: false, crisis: 'danger' }, quickReply: { type: 'practical', fact: 'smoking' } }),
    ]);
    const result = await service.send('u1', { text: '누가 집 앞에 계속 서 있어요' }, later(1));
    expect(result.messages.map((m) => m.text)).toEqual(['누가 집 앞에 계속 서 있어요', '많이 무서웠겠어요.', GALPI_COPY.crisis.danger]);
    expect(result.messages[1].quickReply).toBeUndefined();
  });

  it('읽을 수 없는 답이 두 번 오면 대체 문장으로 답하고, 내 말은 남는다 (리뷰 1)', async () => {
    const { db, llm, service } = await started(['안녕하세요!', '```\n깨진 답\n```']);
    const result = await service.send('u1', { text: '퇴근하고 걸어요' }, later(1));
    expect(llm.calls).toHaveLength(2);
    expect(result.messages[1].text).toBe(GALPI_COPY.fallback);
    expect(db.galpiMessages.some((m) => m.sender === 'user' && m.content === '퇴근하고 걸어요')).toBe(true);
  });

  it('LLM 이 실패해도 대체 문장으로 답한다', async () => {
    const failing: LlmProvider = { complete: () => Promise.reject(new Error('llm down')) };
    const { service } = await started([], {}, failing);
    const result = await service.send('u1', { text: '퇴근하고 걸어요' }, later(1));
    expect(result.messages[1].text).toBe(GALPI_COPY.fallback);
  });

  it('금지 표현이 나오면 한 번 다시 묻는다', async () => {
    const { llm, service } = await started([reply('운명 같은 이야기네요.'), reply('오, 좋다. 혼자 걸어요?')]);
    const result = await service.send('u1', { text: '퇴근하고 걸어요' }, later(1));
    expect(llm.calls).toHaveLength(2);
    expect(llm.calls[1].messages[llm.calls[1].messages.length - 1].content).toContain('쓰지 않는 말(운명)');
    expect(result.messages[1].text).toBe('오, 좋다. 혼자 걸어요?');
  });

  it('이모지는 하나만 남긴다', async () => {
    const { service } = await started([reply('좋다 🙂🙂')]);
    expect((await service.send('u1', { text: '산책했어요' }, later(1))).messages[1].text).toBe('좋다 🙂');
  });

  describe('실용 정보는 서버가 정한 문장으로 묻는다 — 문장과 버튼이 어긋나지 않게 (실제 평가 12-20)', () => {
    const PRACTICAL = POLICY.galpi.practicalAsk;
    const knowFact = (db: FakePrisma, key: string, value: string) =>
      db.profileFact.upsert({ where: { userId_key: { userId: 'u1', key } }, create: { userId: 'u1', key, value }, update: {} });
    /** 이야기를 충분히 나눈 사람 — 실용 정보를 물을 만큼 */
    const talked = (db: FakePrisma) => { db.galpiStates[0].userTurns = PRACTICAL.minUserTurns; };

    it('모르는 실용 정보가 있으면 모델은 반응만 하고, 서버가 정해진 질문과 버튼을 붙인다', async () => {
      const { db, llm, service } = await started([reply('주말에 걷는 거 좋다.')]);
      talked(db);
      const result = await service.send('u1', { text: '주말엔 한강을 걸어요' }, later(1));
      expect(contextOf(llm)).toContain(`[이번 수] ${MOVE_INSTRUCTIONS.react}`);
      expect(result.messages.map((m) => m.text)).toEqual(['주말엔 한강을 걸어요', '주말에 걷는 거 좋다.', GALPI_COPY.practicalAsk.smoking]);
      expect(result.messages[2].quickReply).toMatchObject({ type: 'practical', fact: 'smoking', answeredKey: null });
      expect(db.galpiStates[0].galpiQuestionStreak).toBe(1);
    });

    it('이야기를 아직 조금밖에 안 나눴으면 묻지 않는다', async () => {
      const { db, service } = await started([reply('주말에 걷는 거 좋다. 어디를 걸어요?')]);
      db.galpiStates[0].userTurns = PRACTICAL.minUserTurns - 2;
      const result = await service.send('u1', { text: '주말엔 걸어요' }, later(1));
      expect(result.messages.map((m) => m.text)).not.toContain(GALPI_COPY.practicalAsk.smoking);
    });

    it('아는 칸은 건너뛰고 다음 칸을 묻는다', async () => {
      const { db, service } = await started([reply('주말에 걷는 거 좋다.')]);
      talked(db);
      await knowFact(db, 'smoking', 'no');
      const result = await service.send('u1', { text: '주말엔 한강을 걸어요' }, later(1));
      expect(result.messages[2]).toMatchObject({ text: GALPI_COPY.practicalAsk.marriage_intent, quickReply: { type: 'practical', fact: 'marriage_intent' } });
    });

    it('최근에 실용 질문을 했으면 잇달아 묻지 않는다 — 답했든 안 했든', async () => {
      const { db, service } = await started([reply('주말에 걷는 거 좋다.'), reply('한강 좋죠. 누구랑 걸어요?')]);
      talked(db);
      await service.send('u1', { text: '주말엔 한강을 걸어요' }, later(1));
      await knowFact(db, 'smoking', 'no');
      const second = await service.send('u1', { text: '한강이 가까워요' }, later(2));
      expect(second.messages.map((m) => m.text)).not.toContain(GALPI_COPY.practicalAsk.marriage_intent);
    });

    it('물어 두고 답을 안 받은 칸은 간격이 지나도 다시 묻지 않고 다음 칸을 묻는다', async () => {
      const { db, service } = await started([reply('주말에 걷는 거 좋다.')]);
      talked(db);
      await saveGalpiLine(db as unknown as PrismaService, 'u1', { content: GALPI_COPY.practicalAsk.smoking, quickReply: { type: 'practical', fact: 'smoking' } }, new Date(NOW.getTime() + 1));
      for (let i = 0; i < PRACTICAL.gapGalpiLines; i += 1) {
        await saveGalpiLine(db as unknown as PrismaService, 'u1', { content: `이야기 ${i}` }, new Date(NOW.getTime() + 2 + i));
      }
      const result = await service.send('u1', { text: '주말엔 한강을 걸어요' }, later(1));
      expect(result.messages[2]).toMatchObject({ text: GALPI_COPY.practicalAsk.marriage_intent });
    });

    it('사용자가 이야기를 들려주는 중이면 묻지 않는다', async () => {
      const { db, service } = await started([reply('그랬구나, 더 들려줘요.')]);
      talked(db);
      db.galpiStates[0].lastSignals = { opened: true };
      const result = await service.send('u1', { text: '사실 요즘 마음이 힘들어요' }, later(1));
      expect(result.messages.map((m) => m.text)).not.toContain(GALPI_COPY.practicalAsk.smoking);
    });

    it('조건 허락을 묻는 턴에는 실용 질문을 하지 않는다 — 한 턴에 질문은 하나', async () => {
      const { db, service } = await started([reply('오, 판교에 있구나.')]);
      talked(db);
      await knowFact(db, 'company', 'A사');
      const result = await service.send('u1', { text: '저는 판교에 있는 회사에 다녀요' }, later(1));
      expect(result.messages.map((m) => m.text)).toEqual(['저는 판교에 있는 회사에 다녀요', '오, 판교에 있구나.', GALPI_COPY.conditionAsk.company]);
    });

    it('모델이 실용 정보 버튼을 붙여도 쓰지 않는다 — 서버만 묻는다', async () => {
      const { service } = await started([reply('담배 피우는 분은 괜찮아요?', { quickReply: { type: 'practical', fact: 'smoking' } })]);
      const result = await service.send('u1', { text: '연애 얘기 해요' }, later(1));
      expect(result.messages[1].quickReply).toBeUndefined();
    });
  });

  describe('조건 정보 편지 허락은 서버가 묻는다 — 고정 수 (설계 4.2, 실제 평가 12-13)', () => {
    const knowCompany = (db: FakePrisma, updatedAt = NOW) =>
      db.profileFact.upsert({ where: { userId_key: { userId: 'u1', key: 'company' } }, create: { userId: 'u1', key: 'company', value: 'A사', updatedAt }, update: {} });

    it('그 이야기가 나온 대화에서만 묻는다 — 지난 대화에서 안 조건은 다음 대화 첫마디에 꺼내지 않는다 (운영자 결정 12-20)', async () => {
      const { db, llm, service } = await started([reply('오, 좋은 아침이에요.')]);
      await knowCompany(db, new Date(NOW.getTime() - (POLICY.galpi.agent.threadIdleMinutes + 1) * 60_000));
      const result = await service.send('u1', { text: '좋은 아침이에요' }, later(1));
      expect(contextOf(llm)).not.toContain(`[이번 수] ${MOVE_INSTRUCTIONS.react}`);
      expect(result.messages.map((m) => m.text)).not.toContain(GALPI_COPY.conditionAsk.company);
    });

    it('물을 조건이 있으면 모델은 반응만 하고, 서버가 정해진 말과 버튼을 붙인다', async () => {
      const { db, llm, service } = await started([reply('오, 판교에 있구나.')]);
      await knowCompany(db);
      const result = await service.send('u1', { text: '저는 판교에 있는 회사에 다녀요' }, later(1));
      expect(contextOf(llm)).toContain(`[이번 수] ${MOVE_INSTRUCTIONS.react}`);
      expect(result.messages.map((m) => m.text)).toEqual(['저는 판교에 있는 회사에 다녀요', '오, 판교에 있구나.', GALPI_COPY.conditionAsk.company]);
      expect(result.messages[2].quickReply).toMatchObject({ type: 'condition_permission', fact: 'company', answeredKey: null });
      // 서버가 질문을 했으니 갈피가 물은 턴으로 센다
      expect(db.galpiStates[0].galpiQuestionStreak).toBe(1);
    });

    it('물어 두고 답을 안 받은 조건은 다시 묻지 않는다', async () => {
      const { db, llm, service } = await started([reply('오, 판교에 있구나.'), reply('회사는 집에서 가까워요?')]);
      await knowCompany(db);
      await service.send('u1', { text: '저는 판교에 있는 회사에 다녀요' }, later(1));
      const second = await service.send('u1', { text: '네 일은 재밌는데 출퇴근이 멀어요' }, later(2));
      expect(contextOf(llm, 1)).toContain(`[이번 수] ${MOVE_INSTRUCTIONS.follow}`);
      expect(second.messages.map((m) => m.text)).not.toContain(GALPI_COPY.conditionAsk.company);
    });

    it('사용자가 이야기를 들려주는 중이면 묻지 않는다', async () => {
      const { db, llm, service } = await started([reply('그랬구나, 더 들려줘요.')]);
      await knowCompany(db);
      db.galpiStates[0].lastSignals = { opened: true };
      const result = await service.send('u1', { text: '사실 회사에서 요즘 마음이 힘들어요' }, later(1));
      expect(contextOf(llm)).toContain(`[이번 수] ${MOVE_INSTRUCTIONS.follow}`);
      expect(result.messages.map((m) => m.text)).not.toContain(GALPI_COPY.conditionAsk.company);
    });

    it('모델이 직접 조건 허락 버튼을 붙여도 쓰지 않는다 — 서버만 묻는다', async () => {
      const { db, service } = await started([reply('편지에 적어도 될까요?', { quickReply: { type: 'condition_permission', fact: 'company' } })]);
      db.galpiStates[0].lastSignals = { opened: true };
      await knowCompany(db);
      const result = await service.send('u1', { text: '사실 회사에서 요즘 마음이 힘들어요' }, later(1));
      expect(result.messages[1].quickReply).toBeUndefined();
    });
  });

  it('조건 허락 버튼은 이미 답한 칸이면 버린다', async () => {
    const { db, service } = await started([reply('편지에 적어도 될까요?', { quickReply: { type: 'condition_permission', fact: 'company' } })]);
    await db.profileFact.upsert({ where: { userId_key: { userId: 'u1', key: 'company' } }, create: { userId: 'u1', key: 'company', value: 'A사', letterAllowed: false }, update: {} });
    expect((await service.send('u1', { text: 'A사 다녀요' }, later(1))).messages[1].quickReply).toBeUndefined();
  });

  it('사용자가 반말을 쓰면 말 놓기를 한 번 꺼낸다', async () => {
    const casual = reply('오, 그랬구나.', { signals: { userUsedCasual: true, crisis: 'none' } });
    const { db, service } = await started([casual, casual]);
    const first = await service.send('u1', { text: 'ㅇㅇ 오늘 피곤했어' }, later(1));
    expect(first.messages[2]).toMatchObject({ text: GALPI_COPY.speechOffer, quickReply: { type: 'speech_level', answeredKey: null } });
    near(db.galpiStates[0].casualOfferedAt, answeredAt(1));
    const second = await service.send('u1', { text: '진짜 피곤해' }, later(2));
    expect(second.messages).toHaveLength(2);
  });

  it('답이 질문으로 끝난 턴에는 말 놓기를 붙이지 않고, 질문 없는 턴을 기다린다 — 한 턴에 질문은 하나 (실제 평가 12-13)', async () => {
    const asking = reply('오, 그랬구나. 오늘은 뭐 했어요?', { signals: { userUsedCasual: true, crisis: 'none' } });
    const quiet = reply('오, 그랬구나.', { signals: { userUsedCasual: true, crisis: 'none' } });
    const { db, service } = await started([asking, quiet]);
    const first = await service.send('u1', { text: 'ㅇㅇ 오늘 피곤했어' }, later(1));
    expect(first.messages.map((m) => m.text)).not.toContain(GALPI_COPY.speechOffer);
    expect(db.galpiStates[0].casualOfferedAt).toBeNull();
    const second = await service.send('u1', { text: '그냥 집에 있었어' }, later(2));
    expect(second.messages.map((m) => m.text)).toContain(GALPI_COPY.speechOffer);
  });

  it('알게 되고 60분 넘게 지나 다시 말하면 말 놓기를 꺼낸다', async () => {
    const { db, service } = await started([reply('오랜만이에요.')]);
    db.galpiStates[0].knownAt = new Date(later(1).getTime() - 61 * 60_000);
    const result = await service.send('u1', { text: '안녕' }, later(1));
    expect(result.messages.map((m) => m.text)).toContain(GALPI_COPY.speechOffer);
  });


  it('"다른 얘기 할래요"는 턴으로 세지 않고, 이유를 묻지 말라고 알린다', async () => {
    const { db, llm, service } = await started([reply('그럼 요즘 즐거운 건 뭐예요?')]);
    const result = await service.send('u1', { text: '', skipped: true }, later(1));
    expect(result.messages[0]).toMatchObject({ from: 'me', text: GALPI_SKIP_TEXT });
    expect(db.galpiStates[0].userTurns).toBe(0);
    expect(llm.calls[0].messages[1].content).toContain('이유를 묻지 말고');
  });

  it('말을 놓은 뒤의 갈피 말만 반말 호칭이 되고, 지난 말은 그대로다', async () => {
    const { db, service } = await started([reply('{name}, 반가워요'), reply('{name}, 또 왔네')]);
    const before = await service.send('u1', { text: '안녕' }, later(1));
    db.galpiStates[0].speechLevel = 'casual';
    db.galpiStates[0].casualOfferedAt = later(2);
    const after = await service.send('u1', { text: '나 왔어' }, later(3));
    expect(after.messages[1].text).toBe('지은아, 또 왔네');
    const all = await service.history('u1', {});
    expect(all.messages.find((m) => m.id === before.messages[1].id)?.text).toBe('지은 님, 반가워요');
  });

  it('갈피가 가명 [이름] 을 그대로 쓰면 호칭으로 바꿔 보낸다', async () => {
    const { service } = await started([reply('[이름], 반가워요')]);
    expect((await service.send('u1', { text: '안녕' }, later(1))).messages[1].text).toBe('지은 님, 반가워요');
  });


  it('갈피 빼기로 지운 원문은 다음 프롬프트에 들어가지 않는다 (리뷰 5)', async () => {
    const { db, llm, wiki, service } = await started([reply('그렇구나.'), reply('응응.')]);
    await service.send('u1', { text: '사실 전 회사가 싫어요' }, later(1));
    const source = db.galpiMessages.find((m) => m.content === '사실 전 회사가 싫어요');
    const claim = await db.wikiClaim.create({ data: { userId: 'u1', page: 'now', text: '회사가 싫다', sources: { create: [{ messageId: source?.id }] } } });
    await wiki.removeClaim('u1', claim.id);
    await service.send('u1', { text: '오늘은 괜찮아요' }, later(2));
    const prompt = llm.calls[1].messages.map((m) => m.content).join('\n');
    expect(prompt).not.toContain('회사가 싫어요');
  });

  it('지운 원문이 유일한 출처였던 다른 문장도 다음 프롬프트에서 사라진다 (리뷰 5)', async () => {
    const { db, llm, wiki, service } = await started([reply('그렇구나.'), reply('응응.')]);
    await service.send('u1', { text: '사실 전 회사가 싫어요' }, later(1));
    const source = db.galpiMessages.find((m) => m.content === '사실 전 회사가 싫어요');
    const removed = await db.wikiClaim.create({ data: { userId: 'u1', page: 'now', text: '회사가 싫다', sources: { create: [{ messageId: source?.id }] } } });
    // 같은 원문에서만 나온 다른 문장 — 출처가 없어지면 함께 지워진다
    await db.wikiClaim.create({ data: { userId: 'u1', page: 'people', text: '직장 동료와 거리를 둔다', sources: { create: [{ messageId: source?.id }] } } });
    await wiki.removeClaim('u1', removed.id);
    await service.send('u1', { text: '오늘은 괜찮아요' }, later(2));
    const prompt = llm.calls[1].messages.map((m) => m.content).join('\n');
    expect(prompt).not.toContain('회사가 싫');
    expect(prompt).not.toContain('직장 동료');
  });
});

describe('LLM 이 이상한 답을 줘도 (리뷰 1)', () => {
  const broken: [string, string][] = [
    ['JSON 이 아닌 글', '안녕하세요!'],
    ['빈 응답', ''],
    ['공백뿐인 응답', '  \n '],
    ['JSON null', 'null'],
    ['JSON 배열', '[]'],
    ['messages 가 글', '{"messages":"안녕"}'],
    ['말풍선 text 가 숫자', '{"messages":[{"text":42}]}'],
    ['말풍선이 공백뿐', '{"messages":[{"text":"   "}]}'],
    ['금지 이모지뿐인 말풍선', '{"messages":[{"text":"😭😭"}]}'],
    ['messages 가 없음', '{"foo":1}'],
    ['중간에 끊긴 JSON', '{"messages":[{"text":"안녕'],
  ];

  it.each(broken)('%s — 내 말은 남고 대체 문장으로 답한다, 500 이 나지 않는다', async (_name, answer) => {
    const { db, llm, service } = await started([answer, answer]);
    const result = await service.send('u1', { text: '퇴근하고 걸어요' }, later(1));
    expect(llm.calls).toHaveLength(2);
    expect(result.messages.map((m) => m.text)).toEqual(['퇴근하고 걸어요', GALPI_COPY.fallback]);
    expect(db.galpiMessages.some((m) => m.sender === 'user' && m.content === '퇴근하고 걸어요')).toBe(true);
  });

  it('코드펜스로 감싼 JSON 은 그대로 읽는다 — 다시 묻지 않는다', async () => {
    const { llm, service } = await started([`\`\`\`json\n${reply('오, 좋다.')}\n\`\`\``]);
    const result = await service.send('u1', { text: '산책했어요' }, later(1));
    expect(llm.calls).toHaveLength(1);
    expect(result.messages[1].text).toBe('오, 좋다.');
  });

  it('첫 답이 깨졌어도 두 번째가 괜찮으면 그 답으로 한다', async () => {
    const { llm, service } = await started(['', reply('오, 좋다.')]);
    const result = await service.send('u1', { text: '산책했어요' }, later(1));
    expect(llm.calls).toHaveLength(2);
    expect(llm.calls[1].messages[llm.calls[1].messages.length - 1].content).toContain('형식에 맞지 않았다');
    expect(result.messages[1].text).toBe('오, 좋다.');
  });
});

describe('버려진 답이 위기 신호를 알렸을 때 — 안전 안내는 잃지 않는다 (리뷰 1)', () => {
  const flagged = (text: string, crisis: string) => reply(text, { signals: { userUsedCasual: false, crisis } });
  const tired = '요즘 많이 지쳐요';

  it.each([
    ['self_harm', GALPI_COPY.crisis.selfHarm],
    ['danger', GALPI_COPY.crisis.danger],
  ])('금지 표현으로 두 번 버려져도 첫 답이 알린 %s 신호는 남는다 — 대체 문장 뒤에 안전 안내', async (crisis, message) => {
    const { db, llm, service } = await started([flagged('운명 같은 이야기네요.', crisis), reply('운명이에요.')]);
    const result = await service.send('u1', { text: tired }, later(1));
    expect(llm.calls).toHaveLength(2);
    expect(result.messages.map((m) => m.text)).toEqual([tired, GALPI_COPY.fallback, message]);
    expect(result.messages[1].quickReply).toBeUndefined();
    expect(db.galpiMessages.filter((m) => m.safety).map((m) => m.content)).toEqual([message]);
  });

  it('두 번째 답이 버려지며 알린 신호도 센다 — 더 강한 쪽이 남는다', async () => {
    const { service } = await started([flagged('운명 같은 이야기네요.', 'danger'), flagged('운명이에요.', 'self_harm')]);
    const result = await service.send('u1', { text: tired }, later(1));
    expect(result.messages.map((m) => m.text)).toEqual([tired, GALPI_COPY.fallback, GALPI_COPY.crisis.selfHarm]);
  });

  it('버려진 답이 위기 신호를 알리지 않았으면 안전 안내를 붙이지 않는다', async () => {
    const { db, service } = await started([reply('운명 같은 이야기네요.'), reply('운명이에요.')]);
    const result = await service.send('u1', { text: tired }, later(1));
    expect(result.messages.map((m) => m.text)).toEqual([tired, GALPI_COPY.fallback]);
    expect(db.galpiMessages.some((m) => m.safety)).toBe(false);
  });

  it('다시 물어 받은 답이 괜찮아도 첫 답이 알린 신호는 남는다 — 답 뒤에 안전 안내, 버튼은 버린다', async () => {
    const { db, service } = await started([
      flagged('운명 같은 이야기네요.', 'self_harm'),
      reply('많이 힘들었겠어요.', { quickReply: { type: 'practical', fact: 'smoking' } }),
    ]);
    const result = await service.send('u1', { text: tired }, later(1));
    expect(result.messages.map((m) => m.text)).toEqual([tired, '많이 힘들었겠어요.', GALPI_COPY.crisis.selfHarm]);
    expect(result.messages[1].quickReply).toBeUndefined();
    expect(db.galpiMessages.filter((m) => m.safety)).toHaveLength(1);
  });

  it('쓸 수 있는 말풍선이 없는 답이 알린 신호도 남는다 — 다시 물어도 안 되면 대체 문장 뒤에 안전 안내', async () => {
    const { db, llm, service } = await started(['{"bubbles":[],"signals":{"crisis":"self_harm"}}', '```\n깨진 답\n```']);
    const result = await service.send('u1', { text: tired }, later(1));
    expect(llm.calls).toHaveLength(2);
    expect(result.messages.map((m) => m.text)).toEqual([tired, GALPI_COPY.fallback, GALPI_COPY.crisis.selfHarm]);
    expect(db.galpiMessages.filter((m) => m.safety).map((m) => m.content)).toEqual([GALPI_COPY.crisis.selfHarm]);
  });

  it('말풍선 없이 신호만 알린 답 뒤에 LLM 이 실패해도 신호는 남는다', async () => {
    const complete = vi
      .fn()
      .mockResolvedValueOnce({ content: '{"messages":[],"signals":{"crisis":"danger"}}', inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 })
      .mockRejectedValue(new Error('llm down'));
    const { service } = await started([], {}, { complete });
    const result = await service.send('u1', { text: tired }, later(1));
    expect(result.messages.map((m) => m.text)).toEqual([tired, GALPI_COPY.fallback, GALPI_COPY.crisis.danger]);
  });

  it('읽을 수 없는 답은 신호도 없다 — 이어서 읽을 수 있는 답이 알린 신호만 남는다', async () => {
    const { service } = await started(['안녕하세요!', flagged('운명이에요.', 'danger')]);
    const result = await service.send('u1', { text: tired }, later(1));
    expect(result.messages.map((m) => m.text)).toEqual([tired, GALPI_COPY.fallback, GALPI_COPY.crisis.danger]);
  });

  it('LLM 이 실패하면 신호가 없다 — 대체 문장만 하고 안전 안내는 붙이지 않는다', async () => {
    const failing: LlmProvider = { complete: () => Promise.reject(new Error('llm down')) };
    const { db, service } = await started([], {}, failing);
    const result = await service.send('u1', { text: tired }, later(1));
    expect(result.messages.map((m) => m.text)).toEqual([tired, GALPI_COPY.fallback]);
    expect(db.galpiMessages.some((m) => m.safety)).toBe(false);
  });

  it('첫 답이 신호를 알리고 버려진 뒤 다시 묻다가 LLM 이 실패해도 신호는 남는다', async () => {
    const complete = vi
      .fn()
      .mockResolvedValueOnce({ content: flagged('운명 같은 이야기네요.', 'self_harm'), inputTokens: 0, cachedInputTokens: 0, outputTokens: 0 })
      .mockRejectedValue(new Error('llm down'));
    const { db, service } = await started([], {}, { complete });
    const result = await service.send('u1', { text: tired }, later(1));
    expect(complete).toHaveBeenCalledTimes(2);
    expect(result.messages.map((m) => m.text)).toEqual([tired, GALPI_COPY.fallback, GALPI_COPY.crisis.selfHarm]);
    expect(db.galpiMessages.filter((m) => m.safety).map((m) => m.content)).toEqual([GALPI_COPY.crisis.selfHarm]);
  });

  it('안전 안내 뒤에는 말 놓기도 꺼내지 않는다', async () => {
    const { db, service } = await started([
      flagged('운명 같은 이야기네요.', 'self_harm'),
      reply('운명이에요.', { signals: { userUsedCasual: true, crisis: 'none' } }),
    ]);
    await service.send('u1', { text: tired }, later(1));
    expect(db.galpiMessages.some((m) => m.content === GALPI_COPY.speechOffer)).toBe(false);
    expect(db.galpiStates[0].casualOfferedAt).toBeNull();
  });
});

describe('깨진 글자 (리뷰 1 — 저장이 거절돼 500 이 나지 않는다)', () => {
  it('내 말의 짝 없는 서로게이트·널 문자는 빼고 저장한다 — LLM 에도 가지 않는다', async () => {
    const { db, llm, service } = await started([reply('좋다.')]);
    const result = await service.send('u1', { text: '퇴근하고\ud83d 걸어요\u0000 🙂' }, later(1));
    expect(db.galpiMessages.find((m) => m.sender === 'user')?.content).toBe('퇴근하고 걸어요 🙂');
    expect(result.messages[0].text).toBe('퇴근하고 걸어요 🙂');
    expect(llm.calls[0].messages[llm.calls[0].messages.length - 1].content).toBe('퇴근하고 걸어요 🙂');
  });





  it('갈피 답 말풍선의 짝 없는 서로게이트는 빼고 저장한다', async () => {
    const { db, service } = await started([reply('좋\ud83d다 🙂')]);
    const result = await service.send('u1', { text: '산책했어요' }, later(1));
    expect(result.messages[1].text).toBe('좋다 🙂');
    expect(db.galpiMessages.every((m) => wellFormed(m.content))).toBe(true);
  });

  it('서로게이트 하나뿐인 말풍선은 비어 버리니 버리고, 한 번 다시 묻는다', async () => {
    const { db, llm, service } = await started([reply('\ud83d'), reply('다시 말해 볼게요.')]);
    const result = await service.send('u1', { text: '산책했어요' }, later(1));
    expect(llm.calls).toHaveLength(2);
    expect(result.messages[1].text).toBe('다시 말해 볼게요.');
    expect(db.galpiMessages.every((m) => wellFormed(m.content))).toBe(true);
  });
});

describe('같은 요청이 겹칠 때 (리뷰 2)', () => {
  it('말 놓기는 두 요청이 동시에 와도 한 번만 꺼낸다', async () => {
    const casual = reply('오, 그랬구나.', { signals: { userUsedCasual: true, crisis: 'none' } });
    const { db, service } = await started([casual, casual]);
    await Promise.all([service.send('u1', { text: 'ㅇㅇ 피곤해' }, later(1)), service.send('u1', { text: 'ㅇㅇ 진짜' }, later(1))]);
    expect(db.galpiMessages.filter((m) => m.content === GALPI_COPY.speechOffer)).toHaveLength(1);
    near(db.galpiStates[0].casualOfferedAt, answeredAt(1));
  });
});

describe('말 주고받기 — 더 살펴볼 것', () => {
  it('이전 말도 가명처리해서 보낸다 — 이름·연락처·가린 민감정보 원문이 프롬프트에 없다', async () => {
    const { llm, service } = await started([reply('그렇구나.'), reply('응응.')]);
    await service.send('u1', { text: '저는 지은이에요. 010-1234-5678 로 연락 주세요. 우울증이 있어요' }, later(1));
    await service.send('u1', { text: '지은이는 오늘 걸었어요' }, later(2));
    const prompt = llm.calls[1].messages.map((m) => m.content).join('\n');
    for (const secret of ['지은', '010-1234-5678', '우울증']) expect(prompt).not.toContain(secret);
    expect(prompt).toContain('[이름]');
    expect(prompt).toContain('[연락처]');
  });

  it('버튼은 서버가 붙인 질문에만 — 모델의 말풍선에는 붙지 않는다', async () => {
    const two = JSON.stringify({
      messages: [
        { text: '오, 그렇구나.', expression: 'curious' },
        { text: '걷는 거 좋다.', expression: null },
      ],
      quickReply: { type: 'practical', fact: 'smoking' },
      signals: { userUsedCasual: false, crisis: 'none' },
    });
    const { db, service } = await started([two]);
    db.galpiStates[0].userTurns = POLICY.galpi.practicalAsk.minUserTurns;
    const result = await service.send('u1', { text: '연애 얘기 해요' }, later(1));
    expect(result.messages.map((m) => m.quickReply?.fact)).toEqual([undefined, undefined, undefined, 'smoking']);
    expect(db.galpiMessages.filter((m) => m.quickReply)).toHaveLength(1);
  });

  it('LLM 이 실패해도 내 말은 남고, 로그와 응답에는 오류 문구도 말도 없다 (CLAUDE.md 10.3)', async () => {
    const failing: LlmProvider = { complete: () => Promise.reject(new Error('quota exceeded 퇴근하고 걸어요 010-1234-5678')) };
    const { db, service } = await started([], {}, failing);
    const result = await service.send('u1', { text: '퇴근하고 걸어요' }, later(1));
    expect(db.galpiMessages.some((m) => m.sender === 'user' && m.content === '퇴근하고 걸어요')).toBe(true);
    expect(JSON.stringify(result)).not.toContain('quota');
    expect(warned()).toContain('user=u1');
    expect(warned()).not.toContain('quota');
    expect(warned()).not.toContain('퇴근하고');
    expect(warned()).not.toContain('010');
  });

  it('LLM 실패 로그에는 원인을 가를 칸(상태·code)만 남는다 — OpenAI 응답 본문은 로그에 없다', async () => {
    const body = JSON.stringify({ error: { message: 'Rate limit reached for org-SENTINEL on tokens', type: 'requests', code: 'rate_limit_exceeded' } });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({ ok: false, status: 429, text: async () => body }));
    try {
      const { service } = await started([], {}, new OpenAiLlmService('test-key', 'gpt-5.6-luna'));
      const result = await service.send('u1', { text: '퇴근하고 걸어요' }, later(1));
      expect(result.messages[1].text).toBe(GALPI_COPY.fallback);
      expect(warn.mock.calls).toEqual([['reply llm failed user=u1 error=LlmError status=429 code=rate_limit_exceeded']]);
      expect(warned()).not.toMatch(/SENTINEL|Rate limit|퇴근하고/);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('답을 준비하다 오류가 나도 내 말은 이미 저장돼 있고 한 턴으로 센다 — 임대 뒤 다시 만든다', async () => {
    const { db, wiki, service } = await started();
    vi.spyOn(wiki, 'snapshot').mockRejectedValueOnce(new Error('db down'));
    const result = await service.send('u1', { text: '퇴근하고 걸어요' }, later(1));
    expect(result.messages.map((m) => m.text)).toEqual(['퇴근하고 걸어요']);
    expect(db.galpiMessages.some((m) => m.sender === 'user' && m.content === '퇴근하고 걸어요')).toBe(true);
    expect(db.galpiStates[0]).toMatchObject({ userTurns: 1 });
    near(db.galpiStates[0].replyDueAt, new Date(answeredAt(1).getTime() + LEASE));
  });

  it('읽을 수 없는 답이 두 번 오면 로그에 사용자 ID 만 남긴다', async () => {
    const { service } = await started(['안녕하세요!', '```\n깨진 답\n```']);
    await service.send('u1', { text: '퇴근하고 걸어요' }, later(1));
    expect(warned()).toContain('user=u1');
    expect(warned()).not.toContain('퇴근하고');
    expect(warned()).not.toContain('깨진');
  });
});