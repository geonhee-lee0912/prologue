import { Platform } from 'react-native';
import { listenForLetterTaps } from '../domain/letter-notification';

export type LetterPermission = 'off' | 'on' | 'settings';
let previewPermission: LetterPermission = 'off';

export function observeLetterTaps(receive: (data: unknown) => void) {
  let active = true;
  let unsubscribe: (() => void) | undefined;
  if (Platform.OS !== 'web') {
    void import('expo-notifications').then(n => {
      if (active) unsubscribe = listenForLetterTaps({
        defaultAction: n.DEFAULT_ACTION_IDENTIFIER, listen: n.addNotificationResponseReceivedListener,
        last: n.getLastNotificationResponse, clear: n.clearLastNotificationResponse,
      }, receive);
    }).catch(() => { /* 알림 모듈이 없는 기기에서도 대화방은 일반 경로로 열 수 있다. */ });
  }
  return () => { active = false; unsubscribe?.(); };
}

// 기기 프레임에서의 허용은 미리보기 세션에만 적용한다.
export async function letterPermission(request = false): Promise<LetterPermission> {
  if (Platform.OS === 'web') {
    if (request) previewPermission = 'on';
    return previewPermission;
  }
  const notifications = await import('expo-notifications');
  if (request && Platform.OS === 'android') {
    await notifications.setNotificationChannelAsync('intro-letters', {
      name: '소개 편지', importance: notifications.AndroidImportance.DEFAULT,
    });
  }
  const result = request ? await notifications.requestPermissionsAsync() : await notifications.getPermissionsAsync();
  if (result.granted || result.ios?.status === notifications.IosAuthorizationStatus.PROVISIONAL) return 'on';
  return result.canAskAgain ? 'off' : 'settings';
}
