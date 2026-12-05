import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import type { NoticePreference } from '../domain/announcement-display';

const key = 'prologue.galpi.noticeDisplay';
let sessionPreference: NoticePreference | null = null;

export function readNoticePreference(): NoticePreference | null {
  if (sessionPreference) return sessionPreference;
  try {
    const raw = Platform.OS === 'web' ? window.localStorage.getItem(key) : SecureStore.getItem(key);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (typeof value?.collapsed === 'boolean' && Array.isArray(value.seenIds) &&
        value.seenIds.every((id: unknown) => typeof id === 'string')) return value;
  } catch {
    // 저장된 설정을 불러올 수 없으면 처음 방문한 상태로 연다.
  }
  return null;
}

export function saveNoticePreference(value: NoticePreference) {
  sessionPreference = value;
  try {
    const raw = JSON.stringify(value);
    if (Platform.OS === 'web') window.localStorage.setItem(key, raw);
    else SecureStore.setItem(key, raw);
  } catch {
    // 기기 저장소를 사용할 수 없어도 이번 실행 중에는 선택을 기억한다.
  }
}
