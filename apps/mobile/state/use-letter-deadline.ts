import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { AppState } from 'react-native';

/** 열어 둔 소개는 기한이 지나거나 앱이 재개될 때 접근 여부를 다시 확인한다. */
export function useLetterDeadline(endsAt?: string) {
  const [now, setNow] = useState(() => new Date());
  useFocusEffect(useCallback(() => {
    const refresh = () => setNow(new Date());
    refresh();
    const sub = AppState.addEventListener('change', state => { if (state === 'active') refresh(); });
    const delay = endsAt ? Date.parse(endsAt) - Date.now() : -1;
    const timer = delay > 0 ? setTimeout(refresh, delay) : undefined;
    return () => { sub.remove(); clearTimeout(timer); };
  }, [endsAt]));
  return now;
}
