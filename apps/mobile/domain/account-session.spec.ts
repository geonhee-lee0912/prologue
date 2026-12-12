import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../lib/api';
import { signOut, withdrawAccount } from '../lib/account-session';

vi.mock('../lib/auth-storage', () => ({ authStorage: {} }));

function deps(token: string | null, failure?: Error) {
  return {
    getAccessToken: vi.fn(async () => token),
    clear: vi.fn(async () => undefined),
    logout: vi.fn(async () => { if (failure) throw failure; }),
    withdrawAccount: vi.fn(async () => { if (failure) throw failure; }),
  };
}

describe('로그아웃', () => {
  it('서버 폐기가 실패해도 기기 토큰과 상태는 지운다', async () => {
    const d = deps('token', new Error('offline'));
    await signOut(d);
    expect(d.logout).toHaveBeenCalledWith('token');
    expect(d.clear).toHaveBeenCalledOnce();
  });

  it('서버가 응답하지 않아도 기다림이 끝나면 기기 토큰과 상태를 지운다', async () => {
    vi.useFakeTimers();
    try {
      const d = deps('token');
      d.logout.mockReturnValueOnce(new Promise(() => undefined));
      const done = signOut(d, 3000);
      await vi.advanceTimersByTimeAsync(3000);
      await done;
      expect(d.clear).toHaveBeenCalledOnce();
    } finally {
      vi.useRealTimers();
    }
  });

  it('토큰이 없으면 서버를 부르지 않고 기기만 비운다', async () => {
    const d = deps(null);
    await signOut(d);
    expect(d.logout).not.toHaveBeenCalled();
    expect(d.clear).toHaveBeenCalledOnce();
  });
});

describe('회원 탈퇴', () => {
  it('서버가 받아들였을 때만 탈퇴로 보고 기기를 비운다', async () => {
    const d = deps('token');
    await expect(withdrawAccount(d)).resolves.toBe('withdrawn');
    expect(d.withdrawAccount).toHaveBeenCalledWith('token');
    expect(d.clear).toHaveBeenCalledOnce();
  });

  it('토큰이 없으면 탈퇴했다고 하지 않고 로그인으로 보낸다', async () => {
    const d = deps(null);
    await expect(withdrawAccount(d)).resolves.toBe('login');
    expect(d.withdrawAccount).not.toHaveBeenCalled();
    expect(d.clear).not.toHaveBeenCalled();
  });

  it('만료된 토큰이면 기기를 비우고 로그인으로 보낸다', async () => {
    const d = deps('token', new ApiError('UNAUTHORIZED', 'expired', 401));
    await expect(withdrawAccount(d)).resolves.toBe('login');
    expect(d.clear).toHaveBeenCalledOnce();
  });

  it('서버가 받아들인 뒤 기기 정리가 실패해도 탈퇴로 끝난다', async () => {
    const d = deps('token');
    d.clear.mockRejectedValueOnce(new Error('storage'));
    await expect(withdrawAccount(d)).resolves.toBe('withdrawn');
  });

  it('기기에서 토큰을 읽지 못하면 서버를 부르지 않고 실패로 알린다', async () => {
    const d = deps('token');
    d.getAccessToken.mockRejectedValueOnce(new Error('storage'));
    await expect(withdrawAccount(d)).resolves.toBe('failed');
    expect(d.withdrawAccount).not.toHaveBeenCalled();
  });

  it('그 밖의 실패는 계정과 기기 상태를 그대로 둔다', async () => {
    const d = deps('token', new ApiError('SERVER', 'down', 500));
    await expect(withdrawAccount(d)).resolves.toBe('failed');
    expect(d.clear).not.toHaveBeenCalled();
  });
});
