import { ErrorCode, type GalpiTurnResultDto } from '@prologue/shared';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../lib/api';
import { fromServer, galpiFailure, galpiUsesServer, openGalpi, sendToGalpiServer } from '../lib/galpi-server';
import { mergeServerMessages, retryable } from './galpi-sync';
import type { GalpiMessage } from './types';

vi.mock('../lib/auth-storage', () => ({ authStorage: {} }));

const greeting: GalpiTurnResultDto = { messages: [
  { id: 'g0', from: 'galpi', kind: 'emoticon', expression: 'wave', at: '2026-12-12T00:00:00.001Z' },
  { id: 'g1', from: 'galpi', kind: 'text', text: '안녕하세요, 갈피예요.', at: '2026-12-12T00:00:00.002Z' },
] };
const turn: GalpiTurnResultDto = { messages: [
  { id: 'm1', from: 'me', kind: 'text', text: '산책해요', at: '2026-12-12T00:01:00.000Z' },
  { id: 'g2', from: 'galpi', kind: 'text', text: '좋네요', at: '2026-12-12T00:01:00.001Z' },
] };

function deps(token: string | null = 'token') {
  return {
    getAccessToken: vi.fn(async () => token),
    start: vi.fn(async () => greeting),
    send: vi.fn(async () => turn),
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

  it('첫 만남은 표정과 첫 인사를 앱의 말로 돌려준다', async () => {
    const result = await openGalpi(deps());
    expect(result).toEqual({ kind: 'ok', messages: [
      { id: 'g0', kind: 'emoticon', from: 'galpi', expression: 'wave', at: greeting.messages[0].at },
      { id: 'g1', kind: 'text', from: 'galpi', text: '안녕하세요, 갈피예요.', at: greeting.messages[1].at },
    ] });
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
    const result = await sendToGalpiServer('산책해요', d);
    expect(d.start).toHaveBeenCalledOnce();
    expect(d.send).toHaveBeenCalledTimes(2);
    expect(result.kind === 'ok' && result.messages.map(m => m.id)).toEqual(['g0', 'g1', 'm1', 'g2']);
  });

  it('다시 보내도 첫 인사 전이면 실패로 끝난다 — 계속 되풀이하지 않는다', async () => {
    const d = deps();
    d.send.mockRejectedValue(new ApiError(ErrorCode.GALPI_NOT_STARTED, 'x', 409));
    await expect(sendToGalpiServer('산책해요', d)).resolves.toEqual({ kind: 'failed', reason: 'failed' });
    expect(d.send).toHaveBeenCalledTimes(2);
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
    const merged = mergeServerMessages(opened, [...server(greeting), ...server(turn)], false);
    expect(merged.map(m => m.id)).toEqual(['g0', 'g1', 'm1', 'g2']);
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
});
