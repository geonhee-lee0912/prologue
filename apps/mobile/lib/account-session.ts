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

/** 서버 토큰 폐기를 기다리는 최대 시간. 넘으면 서버 응답 없이 기기에서 나간다 */
const LOGOUT_WAIT_MS = 3000;

/** 로그아웃 — 서버의 갱신 토큰 폐기가 실패하거나 응답이 없어도 이 기기에서는 반드시 나간다 */
export async function signOut(deps: Deps = live, waitMs = LOGOUT_WAIT_MS): Promise<void> {
  const token = await deps.getAccessToken();
  if (token) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const timeout = new Promise<void>(resolve => { timer = setTimeout(resolve, waitMs); });
    await Promise.race([deps.logout(token).catch(() => undefined), timeout]);
    clearTimeout(timer);
  }
  await deps.clear();
}

/**
 * 회원 탈퇴. 서버가 탈퇴를 받아들였을 때만 'withdrawn' 이다.
 * 토큰이 없거나 만료됐으면 다시 로그인하게 하고, 그 밖의 실패는 기기 상태를 지우지 않는다.
 * 서버가 받아들인 뒤에는 기기 정리가 실패해도 탈퇴다 — 남은 토큰은 이미 쓸 수 없다. 이 함수는 throw 하지 않는다
 */
export async function withdrawAccount(deps: Deps = live): Promise<'withdrawn' | 'login' | 'failed'> {
  const clear = () => deps.clear().catch(() => undefined);
  let token: string | null;
  try {
    token = await deps.getAccessToken();
  } catch {
    return 'failed';
  }
  if (!token) return 'login';
  try {
    await deps.withdrawAccount(token);
  } catch (e) {
    if (e instanceof ApiError && e.status === 401) {
      await clear();
      return 'login';
    }
    return 'failed';
  }
  await clear();
  return 'withdrawn';
}
