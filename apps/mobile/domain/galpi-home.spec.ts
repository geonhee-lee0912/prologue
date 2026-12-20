import { describe, expect, it, vi } from 'vitest';
import { galpiReadSaver, refreshGalpiHome } from '../lib/galpi-home';
import type { GalpiMessage } from './types';

vi.mock('../lib/auth-storage', () => ({ authStorage: {}, readDeviceItem: vi.fn(), writeDeviceItem: vi.fn() }));
vi.mock('../state/app-store', () => ({ useAppStore: { getState: () => ({}), subscribe: () => () => {} } }));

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
