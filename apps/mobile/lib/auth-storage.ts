/**
 * 토큰 영구 저장소.
 *
 * - 네이티브 (iOS/Android): expo-secure-store (Keychain/Keystore)
 * - 웹: localStorage (브라우저 미리보기용 fallback)
 */

import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { decodeUserId, liveSessionSubject } from './session-subject';
import { resetAccountState } from '../state/app-store';

const ACCESS_KEY = 'prologue.accessToken';
const REFRESH_KEY = 'prologue.refreshToken';

async function setItem(key: string, value: string): Promise<void> {
  if (Platform.OS === 'web') {
    window.localStorage.setItem(key, value);
    return;
  }
  await SecureStore.setItemAsync(key, value);
}

async function getItem(key: string): Promise<string | null> {
  if (Platform.OS === 'web') {
    return window.localStorage.getItem(key);
  }
  return SecureStore.getItemAsync(key);
}

async function deleteItem(key: string): Promise<void> {
  if (Platform.OS === 'web') {
    window.localStorage.removeItem(key);
    return;
  }
  await SecureStore.deleteItemAsync(key);
}

export const authStorage = {
  async setTokens(accessToken: string, refreshToken: string) {
    const previous = await getItem(ACCESS_KEY);
    const nextAccount = decodeUserId(accessToken);
    if (!nextAccount || !previous || decodeUserId(previous) !== nextAccount) resetAccountState();
    await Promise.all([setItem(ACCESS_KEY, accessToken), setItem(REFRESH_KEY, refreshToken)]);
  },
  getAccessToken: () => getItem(ACCESS_KEY),
  async currentAccount() { return liveSessionSubject(await getItem(ACCESS_KEY)); },
  /** 이 기기에 로그인한 계정 — 토큰이 만료돼도 같은 계정이다(기기에 남기는 값의 열쇠로만 쓴다) */
  async storedAccount() { const token = await getItem(ACCESS_KEY); return token ? decodeUserId(token) : null; },
  getRefreshToken: () => getItem(REFRESH_KEY),
  async clear() {
    resetAccountState();
    await Promise.all([deleteItem(ACCESS_KEY), deleteItem(REFRESH_KEY)]);
  },
};

/** 이 기기에만 남기는 작은 값 — 토큰과 같은 저장소(웹은 localStorage) */
export const readDeviceItem = getItem;
export const writeDeviceItem = setItem;
