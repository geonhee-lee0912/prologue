/**
 * 내 서고 — 갈피가 기억하는 것(`GET /galpi/memories`)을 불러오고 문장을 뺀다(`DELETE /galpi/memories/:id`).
 * 로그인했을 때만 부른다. 토큰이 끝났으면 한 번 새로 받아 다시 부르고, 기다리는 동안 계정이 바뀌면 결과를 버린다.
 * 실패는 조용히 — 이유 대신 'failed' 를 돌려주고 화면이 문구로만 알린다 (설계 2026-12-20 내 서고 화면)
 */
import type { GalpiMemoryDto } from '@prologue/shared';
import { useAppStore } from '../state/app-store';
import { ApiError, api } from './api';
import { authStorage } from './auth-storage';
import { refreshAccessToken } from './profile-server-live';

type MemoryDeps = {
  currentAccount: () => Promise<string | null>;
  getAccessToken: () => Promise<string | null>;
  refreshToken: () => Promise<string | null>;
  list: (token: string) => Promise<GalpiMemoryDto[]>;
  forget: (token: string, id: string) => Promise<unknown>;
  show: (memories: GalpiMemoryDto[]) => void;
  remove: (id: string) => void;
};

const live: MemoryDeps = {
  currentAccount: () => authStorage.storedAccount(),
  getAccessToken: () => authStorage.getAccessToken(),
  refreshToken: () => refreshAccessToken(),
  list: token => api.galpiMemories(token),
  forget: (token, id) => api.galpiForget(token, id),
  show: memories => useAppStore.getState().setGalpiMemories(memories),
  remove: id => useAppStore.getState().removeGalpiMemory(id),
};

const unauthorized = (error: unknown) => error instanceof ApiError && error.status === 401;

/** 토큰으로 부르고, 401 이면 한 번 새로 받아 다시 부른다 */
async function withToken<T>(deps: MemoryDeps, call: (token: string) => Promise<T>): Promise<T> {
  const token = await deps.getAccessToken();
  if (!token) throw new ApiError('UNAUTHORIZED', 'login', 401);
  try {
    return await call(token);
  } catch (error) {
    if (!unauthorized(error)) throw error;
    const fresh = await deps.refreshToken().catch(() => null);
    if (!fresh) throw error;
    return call(fresh);
  }
}

/** 'mock' = 로그인 안 함(부르지 않음). 실패하면 스토어는 그대로 — 가진 목록을 계속 보인다 */
export async function loadGalpiMemories(deps: MemoryDeps = live): Promise<'mock' | 'ok' | 'failed'> {
  const account = await deps.currentAccount().catch(() => null);
  if (!account) return 'mock';
  try {
    const memories = await withToken(deps, deps.list);
    if (await deps.currentAccount().catch(() => null) !== account) return 'failed';
    deps.show(memories ?? []);
    return 'ok';
  } catch {
    return 'failed';
  }
}

/** 이미 없는 기억(404 — 다른 기기에서 뺐다)도 뺀 것으로 본다 */
export async function forgetGalpiMemory(id: string, deps: MemoryDeps = live): Promise<'ok' | 'failed'> {
  try {
    await withToken(deps, token => deps.forget(token, id));
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) return 'failed';
  }
  deps.remove(id);
  return 'ok';
}
