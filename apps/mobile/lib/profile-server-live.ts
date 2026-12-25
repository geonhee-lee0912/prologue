import { Alert, Platform } from 'react-native';
import type { IntroductionCriteria } from '../domain/introduction-criteria';
import { api } from './api';
import { authStorage } from './auth-storage';
import { onlyOneAtATime, saveCriteriaToServer, type ProfileServerDeps } from './profile-server';

type UploadAsset = Parameters<typeof api.uploadPhoto>[1];

/** 웹 미리보기는 blob:·data: 주소라 직접 읽어 File 로 올린다. 앱은 URI 를 그대로 넘긴다 */
async function toUpload(uri: string): Promise<UploadAsset> {
  if (typeof document === 'undefined') return { uri };
  const blob = await (await fetch(uri)).blob();
  const type = blob.type || 'image/jpeg';
  return { uri, mimeType: type, file: new File([blob], `photo.${type.split('/')[1] ?? 'jpg'}`, { type }) };
}

/** 접근 토큰 새로 받기 — 한 번에 하나만. 실패하면 까닭(정지·만료·연결)이 담긴 오류를 그대로 던진다 */
export const renewSession = onlyOneAtATime(async (): Promise<string | null> => {
  const refreshToken = await authStorage.getRefreshToken();
  if (!refreshToken) return null;
  const next = await api.refreshTokens(refreshToken);
  await authStorage.setTokens(next.accessToken, next.refreshToken);
  return next.accessToken;
});

/** 실패를 가리지 않는 곳(프로필·갈피)에서 쓴다 */
export const refreshAccessToken = (): Promise<string | null> => renewSession().catch(() => null);

export const liveProfileDeps: ProfileServerDeps = { getAccessToken: authStorage.getAccessToken, refresh: refreshAccessToken, api, toUpload };

/**
 * 소개 기준을 기기에 저장한 뒤 서버에도 보낸다. 실패해도 기기 값은 그대로 두고 알린다.
 * 로그인하지 않은 미리보기(시나리오)에서는 보내지 않는다
 */
export async function syncCriteria(criteria: IntroductionCriteria | null): Promise<void> {
  if (!criteria || !(await authStorage.getAccessToken())) return;
  if (await saveCriteriaToServer(liveProfileDeps, criteria) === 'ok') return;
  const [title, message] = ['저장하지 못했어요', '다시 시도해 주세요.'];
  if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
  else Alert.alert(title, message);
}
