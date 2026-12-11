import { ApiError, api } from './api';
import { authStorage } from './auth-storage';

type Deps = {
  getAccessToken: () => Promise<string | null>;
  clear: () => Promise<void>;
  logout: (token: string) => Promise<unknown>;
  withdrawAccount: (token: string) => Promise<unknown>;
};

const live: Deps = {
  getAccessToken: authStorage.getAccessToken,
  clear: () => authStorage.clear(),
  logout: token => api.logout(token),
  withdrawAccount: token => api.withdrawAccount(token),
};

/** 로그아웃 — 서버의 갱신 토큰 폐기가 실패해도 이 기기에서는 반드시 나간다 */
export async function signOut(deps: Deps = live): Promise<void> {
  const token = await deps.getAccessToken();
  if (token) await deps.logout(token).catch(() => undefined);
  await deps.clear();
}

/**
 * 회원 탈퇴. 서버가 탈퇴를 받아들였을 때만 'withdrawn' 이다.
 * 토큰이 없거나 만료됐으면 다시 로그인하게 하고, 그 밖의 실패는 기기 상태를 지우지 않는다
 */
export async function withdrawAccount(deps: Deps = live): Promise<'withdrawn' | 'login' | 'failed'> {
  const token = await deps.getAccessToken();
  if (!token) return 'login';
  try {
    await deps.withdrawAccount(token);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      await deps.clear();
      return 'login';
    }
    return 'failed';
  }
  await deps.clear();
  return 'withdrawn';
}
