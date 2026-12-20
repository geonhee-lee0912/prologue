import { describe, expect, it, vi } from 'vitest';
import type { GalpiMemoryDto } from '@prologue/shared';
import { ApiError } from '../lib/api';
import { forgetGalpiMemory, loadGalpiMemories } from '../lib/galpi-memories';

vi.mock('../lib/auth-storage', () => ({ authStorage: {} }));
vi.mock('../lib/profile-server-live', () => ({ refreshAccessToken: vi.fn() }));
vi.mock('../state/app-store', () => ({ useAppStore: { getState: () => ({}) } }));

const walk: GalpiMemoryDto = { id: 'w1', page: 'now', pageTitle: '요즘의 나', text: '퇴근 뒤에는 걷는다' };
const unauthorized = () => new ApiError('UNAUTHORIZED', 'login', 401);

function deps(overrides: Record<string, unknown> = {}) {
  const calls: string[] = [];
  const d = {
    currentAccount: async () => 'u1' as string | null,
    getAccessToken: async () => 'token' as string | null,
    refreshToken: async () => 'fresh' as string | null,
    list: vi.fn(async (_token: string) => [walk]),
    forget: vi.fn(async (_token: string, _id: string) => null),
    show: (memories: GalpiMemoryDto[]) => { calls.push('show:' + memories.length); },
    remove: (id: string) => { calls.push('remove:' + id); },
    resyncChat: async () => { calls.push('chat'); },
    ...overrides,
  };
  return { d, calls };
}

describe('loadGalpiMemories — 서고를 서버에서', () => {
  it('loads memories into the store', async () => {
    const { d, calls } = deps();
    expect(await loadGalpiMemories(d)).toBe('ok');
    expect(calls).toEqual(['show:1']);
  });
  it('does nothing without an account', async () => {
    const { d, calls } = deps({ currentAccount: async () => null });
    expect(await loadGalpiMemories(d)).toBe('mock');
    expect(d.list).not.toHaveBeenCalled();
    expect(calls).toEqual([]);
  });
  it('retries once with a fresh token after 401', async () => {
    const list = vi.fn().mockRejectedValueOnce(unauthorized()).mockResolvedValueOnce([walk]);
    const { d, calls } = deps({ list });
    expect(await loadGalpiMemories(d)).toBe('ok');
    expect(list).toHaveBeenCalledTimes(2);
    expect(list).toHaveBeenLastCalledWith('fresh');
    expect(calls).toEqual(['show:1']);
  });
  it('drops the result when the account changed while loading', async () => {
    let account = 'u1';
    const { d, calls } = deps({ currentAccount: async () => account, list: async () => { account = 'u2'; return [walk]; } });
    expect(await loadGalpiMemories(d)).toBe('failed');
    expect(calls).toEqual([]);
  });
  it('leaves the store as it is when loading fails', async () => {
    const { d, calls } = deps({ list: async () => { throw new Error('offline'); } });
    expect(await loadGalpiMemories(d)).toBe('failed');
    expect(calls).toEqual([]);
  });
});

describe('forgetGalpiMemory — 기억 빼기', () => {
  it('forgets a memory and removes it from the store', async () => {
    const { d, calls } = deps();
    expect(await forgetGalpiMemory('w1', d)).toBe('ok');
    expect(d.forget).toHaveBeenCalledWith('token', 'w1');
    expect(calls).toEqual(['remove:w1', 'show:1', 'chat']);
  });
  it('treats a memory already gone (404) as forgotten', async () => {
    const { d, calls } = deps({ forget: async () => { throw new ApiError('NOT_FOUND', 'gone', 404); } });
    expect(await forgetGalpiMemory('w1', d)).toBe('ok');
    expect(calls).toEqual(['remove:w1', 'show:1', 'chat']);
  });
  it('retries once with a fresh token after 401', async () => {
    const forget = vi.fn().mockRejectedValueOnce(unauthorized()).mockResolvedValueOnce(null);
    const { d, calls } = deps({ forget });
    expect(await forgetGalpiMemory('w1', d)).toBe('ok');
    expect(forget).toHaveBeenLastCalledWith('fresh', 'w1');
    expect(calls).toEqual(['remove:w1', 'show:1', 'chat']);
  });
  it('reloads after forgetting, since the server may drop other sentences from the same talk', async () => {
    const list = vi.fn(async (_token: string) => [] as GalpiMemoryDto[]);
    const { d, calls } = deps({ list });
    expect(await forgetGalpiMemory('w1', d)).toBe('ok');
    expect(list).toHaveBeenCalledTimes(1);
    expect(calls).toEqual(['remove:w1', 'show:0', 'chat']);
  });
  it('drops a load that started before a forget finished', async () => {
    let release!: (memories: GalpiMemoryDto[]) => void;
    const slow = new Promise<GalpiMemoryDto[]>(resolve => { release = resolve; });
    const list = vi.fn().mockReturnValueOnce(slow).mockResolvedValue([]);
    const { d, calls } = deps({ list });
    const loading = loadGalpiMemories(d);
    await new Promise(r => setTimeout(r, 0));
    await forgetGalpiMemory('w1', d);
    release([walk]);
    expect(await loading).toBe('failed');
    expect(calls).toEqual(['remove:w1', 'show:0', 'chat']);
  });
  it('resyncs the galpi chat after forgetting, since the server deleted the source lines', async () => {
    const { d, calls } = deps();
    await forgetGalpiMemory('w1', d);
    expect(calls.at(-1)).toBe('chat');
  });
  it('keeps the memory when forgetting fails', async () => {
    const { d, calls } = deps({ forget: async () => { throw new ApiError('INTERNAL', 'boom', 500); } });
    expect(await forgetGalpiMemory('w1', d)).toBe('failed');
    expect(calls).toEqual([]);
  });
});
