import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { AppState, Linking } from 'react-native';
import { useAppStore } from '../state/app-store';
import { letterPermission, type LetterPermission } from './letter-notifications';

export function useLetterAlerts() {
  const wanted = useAppStore(s => s.letterAlertsEnabled);
  const setWanted = useAppStore(s => s.setLetterAlertsEnabled);
  const [permission, setPermission] = useState<LetterPermission>('off');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const serial = useRef(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    const refresh = async () => {
      const version = ++serial.current;
      try {
        const result = await letterPermission();
        if (active && version === serial.current) setPermission(result);
      } catch { if (active && version === serial.current) setFailed(true); }
    };
    void refresh();
    const sub = AppState.addEventListener('change', state => { if (state === 'active') void refresh(); });
    return () => { active = false; sub.remove(); };
  }, []));
  async function toggle(next: boolean) {
    if (busy) return;
    ++serial.current;
    setFailed(false);
    if (!next) { setWanted(false); return; }
    setBusy(true);
    try {
      if (permission === 'settings') {
        setWanted(true);
        await Linking.openSettings();
      } else {
        const result = await letterPermission(true);
        setPermission(result);
        setWanted(result === 'on');
      }
    } catch { setFailed(true); }
    finally { setBusy(false); }
  }
  return { enabled: wanted && permission === 'on', permission, busy, failed, toggle };
}
