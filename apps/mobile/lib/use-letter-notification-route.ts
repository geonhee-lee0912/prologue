import { usePathname, useRootNavigationState, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';
import { letterNotificationTarget } from '../domain/letter-notification';
import { useAppStore } from '../state/app-store';
import { authStorage } from './auth-storage';
import { observeLetterTaps } from './letter-notifications';

export function useLetterNotificationRoute(ready: boolean) {
  const router = useRouter();
  const rootKey = useRootNavigationState()?.key;
  const path = usePathname();
  const currentPath = useRef(path);
  currentPath.current = path;
  useEffect(() => {
    if (!ready || !rootKey || Platform.OS === 'web') return;
    let active = true;
    let mostRecent = 0;
    const unsubscribe = observeLetterTaps(data => {
      const sequence = ++mostRecent;
      void authStorage.currentAccount().then(account => {
        if (!active || sequence !== mostRecent) return;
        const target = letterNotificationTarget(useAppStore.getState(), account, data);
        if (!target) return;
        if (['/', '/a01-splash'].includes(currentPath.current)) router.replace(target);
        else router.navigate(target);
      }).catch(() => { /* 저장된 세션을 읽지 못하면 편지를 열지 않는다. */ });
    });
    return () => { active = false; unsubscribe(); };
  }, [ready, rootKey, router]);
}
