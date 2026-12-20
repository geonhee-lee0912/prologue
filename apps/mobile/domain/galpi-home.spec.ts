import { describe, expect, it, vi } from 'vitest';
import { galpiReadSaver, openGalpiRoom, refreshGalpiHome, restoreStoredGalpiRead, startGalpiReadPersistence, stopGalpiHomeRefresh } from '../lib/galpi-home';
import { useAppStore } from '../state/app-store';
import type { GalpiMessage } from './types';

vi.mock('../lib/auth-storage', () => ({ authStorage: {}, readDeviceItem: vi.fn(), writeDeviceItem: vi.fn() }));
vi.mock('../lib/profile-server-live', () => ({ refreshAccessToken: vi.fn() }));
vi.mock('../state/app-store', () => ({ useAppStore: { getState: () => ({}), subscribe: vi.fn(() => () => {}) } }));

const greeting: GalpiMessage = { id: 'g1', kind: 'text', from: 'galpi', text: '안녕하세요', at: '2026-12-20T01:00:00.000Z' };

function homeDeps(overrides: Partial<Parameters<typeof refreshGalpiHome>[0] & object> = {}) {
  const calls: string[] = [];
  const deps = {
    currentAccount: async () => 'u1' as string | null,
    loadReadThrough: async () => '10:00' as string | null,
    open: async () => ({ kind: 'ok' as const, messages: [greeting], input: 'free' as const }),
    restoreRead: (at: string | null) => { calls.push('restoreRead:' + at); },
    show: () => { calls.push('show'); },
    setInput: (input: string) => { calls.push('input:' + input); },
    refreshToken: async () => 'new-token' as string | null,
    ...overrides,
  };
  return { deps, calls };
}

describe('refreshGalpiHome — 홈이 갈피의 말을 서버에서 가져온다', () => {
  it('returns mock without calling the server when not logged in', async () => {
    const open = vi.fn();
    const { deps } = homeDeps({ currentAccount: async () => null, open });
    expect(await refreshGalpiHome(deps)).toBe('mock');
    expect(open).not.toHaveBeenCalled();
  });
  it('restores the stored read position before showing server messages', async () => {
    const { deps, calls } = homeDeps();
    expect(await refreshGalpiHome(deps)).toBe('server');
    expect(calls).toEqual(['restoreRead:10:00', 'show', 'input:free']);
  });
  it('stays server mode when the server fails', async () => {
    const { deps, calls } = homeDeps({ open: async () => ({ kind: 'failed' as const, reason: 'failed' as const }) });
    expect(await refreshGalpiHome(deps)).toBe('server');
    expect(calls).toEqual(['restoreRead:10:00']);
  });
  it('does not throw when reading the stored position fails', async () => {
    const { deps, calls } = homeDeps({ loadReadThrough: async () => { throw new Error('storage'); } });
    expect(await refreshGalpiHome(deps)).toBe('server');
    expect(calls).toEqual(['show', 'input:free']);
  });
});

describe('refreshGalpiHome — 계정이 바뀌거나 토큰이 끝났을 때', () => {
  it('drops a late result after the account changed', async () => {
    let account = 'u1';
    const { deps, calls } = homeDeps({
      currentAccount: async () => account,
      open: async () => { account = 'u2'; return { kind: 'ok' as const, messages: [greeting], input: 'free' as const }; },
    });
    await refreshGalpiHome(deps);
    expect(calls).toEqual(['restoreRead:10:00']);
  });
  it('does not restore the read position of a previous account', async () => {
    let account = 'u1';
    const { deps, calls } = homeDeps({
      currentAccount: async () => account,
      loadReadThrough: async () => { account = 'u2'; return '10:00'; },
    });
    await refreshGalpiHome(deps);
    expect(calls).not.toContain('restoreRead:10:00');
  });
  it('retries once after refreshing the token when the server says login', async () => {
    const open = vi.fn()
      .mockResolvedValueOnce({ kind: 'failed', reason: 'login' })
      .mockResolvedValueOnce({ kind: 'ok', messages: [greeting], input: 'free' });
    const { deps, calls } = homeDeps({ open });
    await refreshGalpiHome(deps);
    expect(open).toHaveBeenCalledTimes(2);
    expect(calls).toContain('show');
  });
  it('does not retry when the token cannot be refreshed', async () => {
    const open = vi.fn().mockResolvedValue({ kind: 'failed', reason: 'login' });
    const { deps } = homeDeps({ open, refreshToken: async () => null });
    await refreshGalpiHome(deps);
    expect(open).toHaveBeenCalledTimes(1);
  });
});

describe('restoreStoredGalpiRead — 기기에 남긴 읽은 위치를 되살린다', () => {
  it('restores the stored position for the current account', async () => {
    const restoreRead = vi.fn();
    await restoreStoredGalpiRead({ currentAccount: async () => 'u1', loadReadThrough: async () => '10:00', restoreRead });
    expect(restoreRead).toHaveBeenCalledWith('10:00');
  });
  it('does nothing without an account', async () => {
    const restoreRead = vi.fn();
    await restoreStoredGalpiRead({ currentAccount: async () => null, loadReadThrough: async () => '10:00', restoreRead });
    expect(restoreRead).not.toHaveBeenCalled();
  });
});

describe('galpiReadSaver — 읽은 위치를 계정별로 기기에 남긴다', () => {
  const read = (galpiLastReadAt: string | null) =>
    ({ galpiMessages: [], letters: [], connections: [], galpiLastReadAt, galpiReadIds: [] });
  it('saves the read position for the current account', async () => {
    const save = vi.fn(async () => {});
    await galpiReadSaver({ currentAccount: async () => 'u1', save })(read('A'));
    expect(save).toHaveBeenCalledWith('u1', 'A');
  });
  it('saves only when the position changes', async () => {
    const save = vi.fn(async () => {});
    const saver = galpiReadSaver({ currentAccount: async () => 'u1', save });
    await saver(read('A'));
    await saver(read('A'));
    await saver(read('B'));
    expect(save.mock.calls).toEqual([['u1', 'A'], ['u1', 'B']]);
  });
  it('does not save an empty read position', async () => {
    const save = vi.fn(async () => {});
    await galpiReadSaver({ currentAccount: async () => 'u1', save })(read(null));
    expect(save).not.toHaveBeenCalled();
  });
  it('does not save without an account', async () => {
    const save = vi.fn(async () => {});
    await galpiReadSaver({ currentAccount: async () => null, save })(read('A'));
    expect(save).not.toHaveBeenCalled();
  });
  it('saves again after the account is reset', async () => {
    const save = vi.fn(async () => {});
    let account = 'u1';
    const saver = galpiReadSaver({ currentAccount: async () => account, save });
    await saver(read('A'));
    account = 'u2';
    await saver(read(null));
    await saver(read('A'));
    expect(save.mock.calls).toEqual([['u1', 'A'], ['u2', 'A']]);
  });
  it('does not read the account when the position is unchanged', async () => {
    const currentAccount = vi.fn(async () => 'u1');
    const saver = galpiReadSaver({ currentAccount, save: async () => {} });
    await saver(read('A'));
    await saver(read('A'));
    expect(currentAccount).toHaveBeenCalledTimes(1);
  });
});

describe('startGalpiReadPersistence — 시안 화면은 읽은 위치를 남기지 않는다', () => {
  it('does not save from a preview screen', () => {
    vi.mocked(useAppStore.subscribe).mockClear();
    startGalpiReadPersistence(true)();
    expect(useAppStore.subscribe).not.toHaveBeenCalled();
  });
  it('saves in the real app', () => {
    vi.mocked(useAppStore.subscribe).mockClear();
    startGalpiReadPersistence(false)();
    expect(useAppStore.subscribe).toHaveBeenCalledTimes(1);
  });
});

describe('refreshGalpiHome — 홈을 떠난 뒤 늦게 온 결과는 버린다', () => {
  it('drops a result that arrives after the home lost focus', async () => {
    const { deps, calls } = homeDeps({
      open: async () => { stopGalpiHomeRefresh(); return { kind: 'ok' as const, messages: [greeting], input: 'free' as const }; },
    });
    await refreshGalpiHome(deps);
    expect(calls).not.toContain('show');
    expect(calls).not.toContain('input:free');
  });
  it('applies only the latest of two overlapping refreshes', async () => {
    let release: () => void = () => {};
    const slow = homeDeps({ open: () => new Promise(resolve => { release = () => resolve({ kind: 'ok', messages: [greeting], input: 'free' }); }) });
    const fast = homeDeps();
    const first = refreshGalpiHome(slow.deps);
    await Promise.resolve();
    await refreshGalpiHome(fast.deps);
    release();
    await first;
    expect(fast.calls).toContain('show');
    expect(slow.calls).not.toContain('show');
  });
});

describe('openGalpiRoom — 대화방으로 바로 들어와도 읽던 위치부터', () => {
  it('restores the stored read position before fetching the conversation', async () => {
    const order: string[] = [];
    await openGalpiRoom({
      currentAccount: async () => 'u1',
      loadReadThrough: async () => '10:00',
      restoreRead: at => { order.push('restore:' + at); },
      open: async () => { order.push('open'); return { kind: 'ok', messages: [greeting] }; },
    });
    expect(order).toEqual(['restore:10:00', 'open']);
  });
  it('drops a pending home refresh', async () => {
    let release: () => void = () => {};
    const home = homeDeps({ open: () => new Promise(resolve => { release = () => resolve({ kind: 'ok', messages: [greeting], input: 'free' }); }) });
    const pending = refreshGalpiHome(home.deps);
    await Promise.resolve();
    await openGalpiRoom({ currentAccount: async () => 'u1', loadReadThrough: async () => null, restoreRead: () => {}, open: async () => ({ kind: 'ok', messages: [] }) });
    release();
    await pending;
    expect(home.calls).not.toContain('show');
  });
});
