import { ErrorCode, GALPI_SKIP_TEXT, type GalpiStatusDto, type GalpiTurnResultDto } from '@prologue/shared';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../lib/api';
import { answerOnGalpiServer, fromServer, galpiFailure, galpiUsesServer, openGalpi, pollGalpi, sendToGalpiServer, skipOnGalpiServer } from '../lib/galpi-server';
import { latestServerId, mergeServerMessages, retryable } from './galpi-sync';
import type { GalpiMessage } from './types';

vi.mock('../lib/auth-storage', () => ({ authStorage: {} }));

const greeting: GalpiTurnResultDto = { messages: [
  { id: 'g0', from: 'galpi', kind: 'emoticon', expression: 'wave', at: '2026-12-12T00:00:00.001Z' },
  { id: 'g1', from: 'galpi', kind: 'text', text: '안녕하세요, 갈피예요.', at: '2026-12-12T00:00:00.002Z' },
] };
// 보내면 내 말과 상태만 온다 — 갈피의 답은 텀 뒤에 따로 가져온다 (PR #14)
const turn: GalpiTurnResultDto = {
  messages: [{ id: 'm1', from: 'me', kind: 'text', text: '산책해요', at: '2026-12-12T00:01:00.000Z' }],
  status: { input: 'free', writing: true, introReady: false },
};
const reply: GalpiTurnResultDto = { messages: [{ id: 'g2', from: 'galpi', kind: 'text', text: '좋네요', at: '2026-12-12T00:01:05.000Z' }] };

function deps(token: string | null = 'token') {
  return {
    getAccessToken: vi.fn(async () => token),
    start: vi.fn(async () => greeting),
    send: vi.fn(async (_token: string, _input: { text: string; clientId: string; skipped?: boolean }) => turn),
    status: vi.fn(async (): Promise<GalpiStatusDto> => ({ input: 'free', writing: false, introReady: false })),
    after: vi.fn(async (_token: string, _after: string) => reply),
    answer: vi.fn(async (_token: string, _id: string, _key: string): Promise<GalpiTurnResultDto> => ({ messages: [] })),
  };
}

describe('갈피 서버 연결', () => {
  it('토큰이 있을 때만 서버에 잇는다', async () => {
    await expect(galpiUsesServer(deps())).resolves.toBe(true);
    await expect(galpiUsesServer(deps(null))).resolves.toBe(false);
    const broken = deps();
    broken.getAccessToken.mockRejectedValueOnce(new Error('storage'));
    await expect(galpiUsesServer(broken)).resolves.toBe(false);
  });

  it('첫 만남은 표정과 첫 인사를 앱의 말로 돌려주고, 갈피가 답을 쓰는 중인지 함께 준다', async () => {
    const d = deps();
    d.status.mockResolvedValueOnce({ input: 'free', writing: true, introReady: false });
    const result = await openGalpi(d);
    expect(result).toEqual({ kind: 'ok', writing: true, input: 'free', introReady: false, messages: [
      { id: 'g0', kind: 'emoticon', from: 'galpi', expression: 'wave', at: greeting.messages[0].at },
      { id: 'g1', kind: 'text', from: 'galpi', text: '안녕하세요, 갈피예요.', at: greeting.messages[1].at },
    ] });
  });

  it('보낼 때 중복 방지 번호(clientId)를 붙이고, 내 말과 쓰는 중 여부를 돌려준다', async () => {
    const d = deps();
    const result = await sendToGalpiServer('산책해요', 'local-abc-1', d);
    expect(d.send).toHaveBeenCalledWith('token', { text: '산책해요', clientId: 'local-abc-1' });
    expect(result).toEqual({ kind: 'ok', writing: true, input: 'free', introReady: false, messages: [{ id: 'm1', kind: 'text', from: 'me', text: '산책해요', at: turn.messages[0].at }] });
  });

  it('갈피의 답은 마지막으로 받은 말 뒤를 가져온다 — 상태를 먼저 보고 그다음 말을 읽는다', async () => {
    const d = deps();
    const order: string[] = [];
    d.status.mockImplementationOnce(async () => { order.push('status'); return { input: 'free', writing: false, introReady: false }; });
    d.after.mockImplementationOnce(async () => { order.push('after'); return reply; });
    const result = await pollGalpi('m1', d);
    expect(d.after).toHaveBeenCalledWith('token', 'm1');
    expect(order).toEqual(['status', 'after']);
    expect(result).toEqual({ kind: 'ok', writing: false, input: 'free', introReady: false, messages: [{ id: 'g2', kind: 'text', from: 'galpi', text: '좋네요', at: reply.messages[0].at }] });
  });

  it('다시 들어올 때도 상태를 먼저 보고 그다음 기록을 읽는다 — 그 사이에 저장된 답이 빠지지 않는다', async () => {
    const d = deps();
    const order: string[] = [];
    d.status.mockImplementationOnce(async () => { order.push('status'); return { input: 'free', writing: false, introReady: false }; });
    d.start.mockImplementationOnce(async () => { order.push('start'); return greeting; });
    await openGalpi(d);
    expect(order).toEqual(['status', 'start']);
  });

  it('가져오다 실패하면 이유를 준다 — 화면은 다음 차례에 다시 본다', async () => {
    const d = deps();
    d.status.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await expect(pollGalpi('m1', d)).resolves.toEqual({ kind: 'failed', reason: 'failed' });
  });

  it('오늘 나눌 수 있는 횟수가 다 찼으면 천천히 보내 달라고 하지 않고, 다시 보내기도 두지 않는다', () => {
    expect(galpiFailure(new ApiError(ErrorCode.GALPI_DAILY_LIMIT, 'x', 429))).toBe('limit');
    expect(retryable('limit')).toBe(false);
  });

  it('실패는 이유로 나눈다', () => {
    expect(galpiFailure(new ApiError('UNAUTHORIZED', 'x', 401))).toBe('login');
    expect(galpiFailure(new ApiError(ErrorCode.IDENTITY_VERIFICATION_REQUIRED, 'x', 403))).toBe('identity');
    expect(galpiFailure(new ApiError(ErrorCode.AI_CONSENT_REQUIRED, 'x', 403))).toBe('consent');
    expect(galpiFailure(new ApiError(ErrorCode.ACCOUNT_SUSPENDED, 'x', 403))).toBe('blocked');
    expect(galpiFailure(new ApiError('THROTTLED', 'x', 429))).toBe('tooFast');
    expect(galpiFailure(new TypeError('Failed to fetch'))).toBe('failed');
    expect([retryable('failed'), retryable('tooFast'), retryable('consent'), retryable('login')]).toEqual([true, true, false, false]);
  });

  it('첫 만남이 막히면 throw 하지 않고 이유를 준다', async () => {
    const d = deps();
    d.start.mockRejectedValueOnce(new ApiError(ErrorCode.AI_CONSENT_REQUIRED, 'x', 403));
    await expect(openGalpi(d)).resolves.toEqual({ kind: 'failed', reason: 'consent' });
  });

  it('첫 인사 전이라고 하면 첫 만남을 연 뒤 한 번만 다시 보낸다', async () => {
    const d = deps();
    d.send.mockRejectedValueOnce(new ApiError(ErrorCode.GALPI_NOT_STARTED, 'x', 409));
    const result = await sendToGalpiServer('산책해요', 'local-abc-1', d);
    expect(d.start).toHaveBeenCalledOnce();
    expect(d.send).toHaveBeenCalledTimes(2);
    // 다시 보낼 때도 같은 번호 — 첫 요청이 저장됐어도 두 번 남지 않는다
    expect(d.send.mock.calls.map(c => c[1].clientId)).toEqual(['local-abc-1', 'local-abc-1']);
    expect(result.kind === 'ok' && result.messages.map(m => m.id)).toEqual(['g0', 'g1', 'm1']);
  });

  it('다시 보내도 첫 인사 전이면 실패로 끝난다 — 계속 되풀이하지 않는다', async () => {
    const d = deps();
    d.send.mockRejectedValue(new ApiError(ErrorCode.GALPI_NOT_STARTED, 'x', 409));
    await expect(sendToGalpiServer('산책해요', 'local-abc-1', d)).resolves.toEqual({ kind: 'failed', reason: 'failed' });
    expect(d.send).toHaveBeenCalledTimes(2);
  });

  it('갈피가 건넨 버튼은 말과 함께 가져온다 — 답했는지도', () => {
    const quickReply = { type: 'choice' as const, answeredKey: null, options: [{ key: 'c1', label: '누워 있어요' }, { key: 'own', label: '직접 말할래요' }] };
    expect(fromServer({ id: 'g3', from: 'galpi', kind: 'text', text: '쉬는 날엔?', quickReply, at: '2026-12-12T00:02:00.000Z' }))
      .toEqual({ id: 'g3', kind: 'text', from: 'galpi', text: '쉬는 날엔?', quickReply, at: '2026-12-12T00:02:00.000Z' });
    expect(fromServer({ id: 'm2', from: 'me', kind: 'text', text: '네', at: '2026-12-12T00:02:00.000Z' })).not.toHaveProperty('quickReply');
  });

  it('지금 말할 수 있는지(입력 상태)를 열 때·보낼 때·가져올 때마다 함께 준다', async () => {
    const d = deps();
    d.status.mockResolvedValue({ input: 'reply_only', writing: false, introReady: false });
    d.send.mockResolvedValueOnce({ ...turn, status: { input: 'closed', writing: true, introReady: false } });
    await expect(openGalpi(d)).resolves.toMatchObject({ kind: 'ok', input: 'reply_only' });
    await expect(sendToGalpiServer('산책해요', 'local-abc-1', d)).resolves.toMatchObject({ kind: 'ok', input: 'closed' });
    await expect(pollGalpi('m1', d)).resolves.toMatchObject({ kind: 'ok', input: 'reply_only' });
  });

  it('열 때·보낼 때·가져올 때 상태의 준비 끝(introReady)을 함께 준다 (소개 준비 연결 설계)', async () => {
    const d = deps();
    d.status.mockResolvedValue({ input: 'free', writing: false, introReady: true });
    d.send.mockResolvedValueOnce({ ...turn, status: { input: 'free', writing: true, introReady: true } });
    await expect(openGalpi(d)).resolves.toMatchObject({ kind: 'ok', introReady: true });
    await expect(sendToGalpiServer('산책해요', 'local-abc-2', d)).resolves.toMatchObject({ kind: 'ok', introReady: true });
    await expect(pollGalpi('m1', d)).resolves.toMatchObject({ kind: 'ok', introReady: true });
  });

  it('건너뛰기는 "건너뜀" 표시를 달아 보낸다 — 서버가 정해진 말로 저장한다', async () => {
    const d = deps();
    await skipOnGalpiServer('local-skip-1', d);
    expect(d.send).toHaveBeenCalledWith('token', expect.objectContaining({ clientId: 'local-skip-1', skipped: true }));
  });

  it('버튼 답은 그 말과 고른 key 를 서버에 보내고, 돌아온 내 말·쓰는 중·입력 상태를 준다', async () => {
    const d = deps();
    d.answer.mockResolvedValueOnce({ messages: [{ id: 'm3', from: 'me', kind: 'text', text: '나가요', at: '2026-12-12T00:03:00.000Z' }],
      status: { input: 'free', writing: true, introReady: false } });
    const result = await answerOnGalpiServer('g3', 'c2', d);
    expect(d.answer).toHaveBeenCalledWith('token', 'g3', 'c2');
    expect(result).toEqual({ kind: 'ok', writing: true, input: 'free', introReady: false,
      messages: [{ id: 'm3', kind: 'text', from: 'me', text: '나가요', at: '2026-12-12T00:03:00.000Z' }] });
  });

  it('선택지 답이 "쓰는 중 아님"으로 오면(그 사이 답이 끝났으면) 그 질문 뒤의 말을 한 번 더 가져온다 (PR #17 Codex)', async () => {
    const d = deps();
    const mine = { id: 'm3', from: 'me' as const, kind: 'text' as const, text: '나가요', at: '2026-12-12T00:03:00.000Z' };
    const galpi = { id: 'g4', from: 'galpi' as const, kind: 'text' as const, text: '좋다, 어디로요?', at: '2026-12-12T00:03:01.000Z' };
    d.answer.mockResolvedValueOnce({ messages: [mine], status: { input: 'free', writing: false, introReady: false } });
    d.after.mockResolvedValueOnce({ messages: [mine, galpi] });
    const result = await answerOnGalpiServer('g3', 'c2', d);
    expect(d.after).toHaveBeenCalledWith('token', 'g3');
    expect(result).toMatchObject({ kind: 'ok', writing: false, messages: [{ id: 'm3' }, { id: 'g4', text: '좋다, 어디로요?' }] });
  });

  it('선택지 답이 쓰는 중이면 그대로 두고(화면이 가져온다), 더 가져오기가 실패해도 고른 말은 남긴다', async () => {
    const d = deps();
    const mine = { id: 'm3', from: 'me' as const, kind: 'text' as const, text: '나가요', at: '2026-12-12T00:03:00.000Z' };
    d.answer.mockResolvedValueOnce({ messages: [mine], status: { input: 'free', writing: true, introReady: false } });
    await answerOnGalpiServer('g3', 'c2', d);
    expect(d.after).not.toHaveBeenCalled();
    d.answer.mockResolvedValueOnce({ messages: [mine], status: { input: 'free', writing: false, introReady: false } });
    d.status.mockRejectedValueOnce(new Error('network'));
    await expect(answerOnGalpiServer('g3', 'c2', d)).resolves.toMatchObject({ kind: 'ok', writing: false, messages: [{ id: 'm3' }] });
  });

  it('이미 답한 버튼이라고 하면(다른 기기·응답을 못 받은 재시도) 답한 것으로 보고, 서버에 저장된 그 뒤의 말과 상태를 바로 가져온다 (PR #17 Codex)', async () => {
    const d = deps();
    d.answer.mockRejectedValueOnce(new ApiError(ErrorCode.QUICK_REPLY_INVALID, '이미 답한 질문이에요.', 409));
    d.status.mockResolvedValueOnce({ input: 'free', writing: true, introReady: false });
    d.after.mockResolvedValueOnce({ messages: [{ id: 'm3', from: 'me', kind: 'text', text: '나가요', at: '2026-12-12T00:03:00.000Z' }] });
    await expect(answerOnGalpiServer('g3', 'c2', d)).resolves.toEqual({ kind: 'ok', writing: true, input: 'free', introReady: false,
      messages: [{ id: 'm3', kind: 'text', from: 'me', text: '나가요', at: '2026-12-12T00:03:00.000Z' }] });
    expect(d.after).toHaveBeenCalledWith('token', 'g3');
  });

  it('이미 답했다는데 다시 가져오기도 실패하면 답한 것으로만 본다 — 다음에 열 때 서버 기록으로 맞춰진다', async () => {
    const d = deps();
    d.answer.mockRejectedValueOnce(new ApiError(ErrorCode.QUICK_REPLY_INVALID, '이미 답한 질문이에요.', 409));
    d.status.mockRejectedValueOnce(new Error('network'));
    await expect(answerOnGalpiServer('g3', 'c2', d)).resolves.toEqual({ kind: 'ok', messages: [] });
  });

  it('버튼 답이 막히면 이유를 준다 — 오늘 횟수가 다 찼으면 limit', async () => {
    const d = deps();
    d.answer.mockRejectedValueOnce(new ApiError(ErrorCode.GALPI_DAILY_LIMIT, 'x', 429));
    await expect(answerOnGalpiServer('g3', 'c2', d)).resolves.toEqual({ kind: 'failed', reason: 'limit' });
    d.answer.mockRejectedValueOnce(new ApiError(ErrorCode.QUICK_REPLY_INVALID, 'x', 400));
    await expect(answerOnGalpiServer('g3', 'zz', d)).resolves.toEqual({ kind: 'failed', reason: 'failed' });
  });

  it('표정 없는 표정 말은 버린다', () => {
    expect(fromServer({ id: 'x', from: 'galpi', kind: 'emoticon', at: 'a' })).toBeNull();
  });
});

describe('서버의 말을 대화방에 넣기', () => {
  const card: GalpiMessage = { id: 'card', kind: 'firstIntroReady', from: 'galpi', at: '2026-12-12T00:00:30.000Z' };
  const mockGreeting: GalpiMessage = { id: 'local', kind: 'text', from: 'galpi', text: '예시 인사', at: '2026-12-11T00:00:00.000Z' };
  const server = (r: GalpiTurnResultDto) => r.messages.map(fromServer).filter((m): m is GalpiMessage => m !== null);

  it('다시 열면 글·표정은 서버 것으로 바꾸고 앱의 카드는 시간 순서대로 둔다', () => {
    const merged = mergeServerMessages([mockGreeting, card], server(greeting), true);
    expect(merged.map(m => m.id)).toEqual(['g0', 'g1', 'card']);
  });

  it('보낸 결과는 덧붙이고 이미 있는 말은 한 번만', () => {
    const opened = mergeServerMessages([], server(greeting), true);
    const merged = mergeServerMessages(opened, [...server(greeting), ...server(turn), ...server(reply)], false);
    expect(merged.map(m => m.id)).toEqual(['g0', 'g1', 'm1', 'g2']);
  });

  it('다음에 가져올 자리는 서버에서 받은 말 중 가장 늦은 것 — 앱이 놓은 카드는 자리가 아니다', () => {
    const merged = mergeServerMessages([card], [...server(greeting), ...server(turn)], false);
    expect(latestServerId(merged)).toBe('m1');
    expect(latestServerId([card])).toBeNull();
  });
});

describe('서버로 보내는 말의 상태', () => {
  it('보내는 중 → 실패면 이유를 남기고, 다시 보내 성공하면 대화에 들어간다', async () => {
    const { useAppStore } = await import('../state/app-store');
    const state = useAppStore.getState;
    state().loadScenario('firstRun');
    state().showServerGalpi([{ id: 'g1', kind: 'text', from: 'galpi', text: '안녕하세요', at: '2026-12-12T00:00:00.000Z' }]);
    state().setGalpiDraft('산책해요');
    const id = state().queueGalpiReply('산책해요');
    expect(state().galpiDraft).toBe('');
    expect(state().failedGalpiReplies).toMatchObject([{ id, text: '산책해요', sending: true }]);

    state().settleGalpiReply(id, { kind: 'failed', reason: 'tooFast' });
    expect(state().failedGalpiReplies).toMatchObject([{ id, sending: false, reason: 'tooFast' }]);

    expect(state().queueGalpiReply('산책해요', id)).toBe(id);
    expect(state().failedGalpiReplies).toMatchObject([{ id, sending: true }]);
    state().settleGalpiReply(id, { kind: 'ok', messages: [
      { id: 'm1', kind: 'text', from: 'me', text: '산책해요', at: '2026-12-12T00:01:00.000Z' },
      { id: 'g2', kind: 'text', from: 'galpi', text: '좋네요', at: '2026-12-12T00:01:00.001Z' },
    ] });
    expect(state().failedGalpiReplies).toEqual([]);
    expect(state().galpiMessages.filter(m => m.kind === 'text').map(m => m.id)).toEqual(['g1', 'm1', 'g2']);
    state().loadScenario('firstRun');
  });

  it('건너뛰기는 보내지 못한 말에 건너뛰기라고 남아, 대화방을 나갔다 와서 다시 보내도 건너뛰기로 간다 (PR #17 Codex)', async () => {
    const { useAppStore } = await import('../state/app-store');
    const state = useAppStore.getState;
    state().loadScenario('firstRun');
    const id = state().queueGalpiReply(GALPI_SKIP_TEXT, undefined, true);
    state().settleGalpiReply(id, { kind: 'failed', reason: 'failed' });
    expect(state().failedGalpiReplies).toMatchObject([{ id, skipped: true, sending: false }]);
    expect(state().queueGalpiReply(GALPI_SKIP_TEXT, id)).toBe(id);
    expect(state().failedGalpiReplies).toMatchObject([{ id, skipped: true, sending: true }]);
    const typed = state().queueGalpiReply('산책해요');
    expect(state().failedGalpiReplies.find(r => r.id === typed)?.skipped).toBeUndefined();
    state().loadScenario('firstRun');
  });

  it('보내는 사이 계정이 바뀌었으면(보내던 말이 지워졌으면) 늦게 온 결과를 넣지 않는다', async () => {
    const { useAppStore, resetAccountState } = await import('../state/app-store');
    const state = useAppStore.getState;
    state().loadScenario('firstRun');
    const id = state().queueGalpiReply('산책해요');
    resetAccountState();
    const before = state().galpiMessages;
    state().settleGalpiReply(id, { kind: 'ok', messages: [
      { id: 'm1', kind: 'text', from: 'me', text: '산책해요', at: '2026-12-12T00:01:00.000Z' },
    ] });
    expect(state().galpiMessages).toBe(before);
    expect(state().failedGalpiReplies).toEqual([]);
    state().settleGalpiReply(id, { kind: 'failed', reason: 'tooFast' });
    expect(state().failedGalpiReplies).toEqual([]);
    state().loadScenario('firstRun');
  });

  it('나중에 가져온 갈피의 답은 대화에 덧붙고, 같은 말은 한 번만 들어간다', async () => {
    const { useAppStore } = await import('../state/app-store');
    const state = useAppStore.getState;
    state().loadScenario('firstRun');
    state().showServerGalpi([{ id: 'm1', kind: 'text', from: 'me', text: '산책해요', at: '2026-12-12T00:01:00.000Z' }]);
    const answer: GalpiMessage = { id: 'g2', kind: 'text', from: 'galpi', text: '좋네요', at: '2026-12-12T00:01:05.000Z' };
    state().addServerGalpi([answer]);
    state().addServerGalpi([answer]);
    expect(state().galpiMessages.filter(m => m.kind === 'text').map(m => m.id)).toEqual(['m1', 'g2']);
    state().loadScenario('firstRun');
  });
});
