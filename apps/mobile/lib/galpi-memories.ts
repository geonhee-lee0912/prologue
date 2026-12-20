/**
 * 내 서고 — 갈피가 기억하는 것(`GET /galpi/memories`)을 불러오고 문장을 뺀다(`DELETE /galpi/memories/:id`).
 * 로그인했을 때만 부른다. 토큰이 끝났으면 한 번 새로 받아 다시 부르고, 기다리는 동안 계정이 바뀌면 결과를 버린다.
 * 실패는 조용히 — 이유 대신 'failed' 를 돌려주고 화면이 문구로만 알린다 (설계 2026-12-20 내 서고 화면)
 */
import type { GalpiMemoryDto } from '@prologue/shared';
import { useAppStore } from '../state/app-store';
import { ApiError, api } from './api';
import { authStorage } from './auth-storage';
import { refreshGalpiHome } from './galpi-home';
import { refreshAccessToken } from './profile-server-live';

type MemoryDeps = {
  currentAccount: () => Promise<string | null>;
  getAccessToken: () => Promise<string | null>;
  refreshToken: () => Promise<string | null>;
  list: (token: string) => Promise<GalpiMemoryDto[]>;
  forget: (token: string, id: string) => Promise<unknown>;
  show: (memories: GalpiMemoryDto[]) => void;
  remove: (id: string) => void;
  /** 갈피 대화를 서버에서 다시 가져온다 — 뺀 문장의 근거 대화 말이 서버에서 지워졌다 */
  resyncChat: () => Promise<unknown>;
};

const live: MemoryDeps = {
  currentAccount: () => authStorage.storedAccount(),
  getAccessToken: () => authStorage.getAccessToken(),
  refreshToken: () => refreshAccessToken(),
  list: token => api.galpiMemories(token),
  forget: (token, id) => api.galpiForget(token, id),
  show: memories => useAppStore.getState().setGalpiMemories(memories),
  remove: id => useAppStore.getState().removeGalpiMemory(id),
  resyncChat: () => refreshGalpiHome(),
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

/** 불러오기·빼기 번호표 — 빼기 전에 시작한 불러오기가 늦게 와 뺀 문장을 되살리지 않게 한다 */
let ticket = 0;

/** 'mock' = 로그인 안 함(부르지 않음). 실패하면 스토어는 그대로 — 가진 목록을 계속 보인다 */
export async function loadGalpiMemories(deps: MemoryDeps = live): Promise<'mock' | 'ok' | 'failed'> {
  const mine = ++ticket;
  const account = await deps.currentAccount().catch(() => null);
  if (!account) return 'mock';
  try {
    const memories = await withToken(deps, deps.list);
    if (mine !== ticket || await deps.currentAccount().catch(() => null) !== account) return 'failed';
    deps.show(memories ?? []);
    return 'ok';
  } catch {
    return 'failed';
  }
}

/** 이미 없는 기억(404 — 다른 기기에서 뺐다)도 뺀 것으로 본다. 뺀 뒤 다시 불러온다(실패해도 빼기는 끝난 것) */
export async function forgetGalpiMemory(id: string, deps: MemoryDeps = live): Promise<'ok' | 'failed'> {
  try {
    await withToken(deps, token => deps.forget(token, id));
  } catch (error) {
    if (!(error instanceof ApiError && error.status === 404)) return 'failed';
  }
  ticket++;
  deps.remove(id);
  // 서버는 근거 대화를 지우며 그 대화에서만 나온 다른 문장도 함께 지운다 — 다시 불러와 화면을 맞춘다
  await loadGalpiMemories(deps);
  // 대화방이 뒤에 열려 있으면(대화방 → 방 → 책장) 지워진 말을 그대로 그린다 — 대화 기록도 서버와 맞춘다
  await deps.resyncChat().catch(() => undefined);
  return 'ok';
}
