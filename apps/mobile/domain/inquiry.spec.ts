import { ErrorCode } from '@prologue/shared';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../lib/api';
import { heldInquiryPass, holdInquiryPass, sendInquiry } from '../lib/inquiry';

vi.mock('../lib/auth-storage', () => ({ authStorage: {} }));
vi.mock('../lib/profile-server-live', () => ({ refreshAccessToken: vi.fn() }));

const input = { body: ' 사실과 달라요 ', email: ' me@example.com ' };
const clean = { body: '사실과 달라요', email: 'me@example.com' };
const refuse = (code: string, status: number) => async () => { throw new ApiError(code, '', status); };

function deps(over = {}) {
  return {
    getAccessToken: async (): Promise<string | null> => 'old',
    refreshAccessToken: async (): Promise<string | null> => 'new',
    send: vi.fn(async () => undefined),
    sendSignedOut: vi.fn(async () => undefined),
    ...over,
  };
}

describe('문의 보내기 (운영자 결정 2026-12-27)', () => {
  it('정지된 사람은 로그인을 거절당하며 받은 확인표로 보낸다 — 로그인 토큰을 찾지 않는다', async () => {
    holdInquiryPass({ kind: 'account', reason: 'money', pass: 'p1' });
    expect(heldInquiryPass('account')?.reason).toBe('money');
    const d = deps({ getAccessToken: async () => { throw new Error('읽지 않는다'); } });
    expect(await sendInquiry('account', input, d)).toBe('ok');
    expect(d.sendSignedOut).toHaveBeenCalledWith('p1', clean);
  });

  it('다른 종류의 확인표는 쓰지 않는다. 확인표가 없거나 시간이 지났으면 다시 로그인하게 한다', async () => {
    holdInquiryPass({ kind: 'account', reason: 'other', pass: 'p1' });
    expect(await sendInquiry('login', input, deps())).toBe('expired');
    holdInquiryPass({ kind: 'login', pass: undefined });
    expect(await sendInquiry('login', input, deps())).toBe('expired');
    holdInquiryPass({ kind: 'login', pass: 'p2' });
    expect(await sendInquiry('login', input, deps({ sendSignedOut: refuse(ErrorCode.UNAUTHORIZED, 401) }))).toBe('expired');
  });

  it('로그인한 사람은 내 계정으로 보내고, 15분이 지났으면 로그인을 이어 한 번 더 보낸다', async () => {
    const seen: string[] = [];
    const send = async (token: string) => { seen.push(token); if (token === 'old') throw new ApiError(ErrorCode.UNAUTHORIZED, '', 401); };
    expect(await sendInquiry('service', input, deps({ send }))).toBe('ok');
    expect(seen).toEqual(['old', 'new']);
    expect(await sendInquiry('service', input, deps({ send, refreshAccessToken: async () => null }))).toBe('login');
    expect(await sendInquiry('service', input, deps({ getAccessToken: async () => null }))).toBe('login');
  });

  it('하루 수를 넘으면 limit, 연결이 끊기거나 다른 오류면 failed', async () => {
    expect(await sendInquiry('service', input, deps({ send: refuse(ErrorCode.DAILY_LIMIT_REACHED, 429) }))).toBe('limit');
    expect(await sendInquiry('service', input, deps({ send: async () => { throw new TypeError('Network request failed'); } }))).toBe('failed');
  });

  it('이메일 모양이 아니면 보내지 않는다', async () => {
    const d = deps();
    expect(await sendInquiry('service', { ...input, email: 'me@' }, d)).toBe('email');
    expect(d.send).not.toHaveBeenCalled();
  });
});
