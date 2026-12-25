import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { Toast } from '../../components/Toast';
import { api } from '../../lib/api';
import { loadProfileWithin } from '../../lib/profile-server';
import { liveProfileDeps, renewSession } from '../../lib/profile-server-live';
import { useAppStore } from '../../state/app-store';
import { authStorage } from '../../lib/auth-storage';
import { readSessionEntry, routeForStep } from '../../lib/onboarding-route';
import { SPACE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

/**
 * A01 — Splash
 *
 * 재진입과 로그인 직후 모두 서버의 최신 가입 단계로 이어진다. 스스로 멈춰 서는 화면은 없다 (운영자 2026-12-25):
 * 로그인이 끝났거나 정지된 계정이면 로그인으로, 탈퇴한 계정이면 가입으로, 연결이 안 되면 토스트를 띄우고 다시 잇는다.
 */
/** 스플래시에서 서버 프로필을 기다리는 최대 시간 — 넘으면 기기 값으로 들어간다 */
const PROFILE_LOAD_MS = 5_000;
/** 연결이 안 될 때 다시 이어 보는 간격 */
const RETRY_MS = 4_000;

export default function A01Splash() {
  const router = useRouter();
  const t = useTheme();
  const { entry, returnTo } = useLocalSearchParams<{ entry?: string; returnTo?: string }>();
  const [attempt, setAttempt] = useState(0);
  const [offline, setOffline] = useState(false);

  useFocusEffect(useCallback(() => {
    let active = true;
    let again: ReturnType<typeof setTimeout> | undefined;
    const login = (notice?: 'suspended') => router.replace({ pathname: '/a03-login', params: {
      mode: 'login', ...(returnTo === 'verification' && { returnTo }), ...(notice && { notice }),
    } });
    const reconnect = () => {
      active = false;
      setOffline(true);
      again = setTimeout(() => setAttempt(value => value + 1), RETRY_MS);
    };
    const controller = new AbortController();
    const deadline = setTimeout(() => {
      if (active) { reconnect(); controller.abort(); }
    }, 12_000);
    const timer = setTimeout(() => {
      void readSessionEntry(authStorage.getAccessToken, token => api.getOnboardingStatus(token, controller.signal), returnTo, renewSession)
        .then(async result => {
          // 가입 상태를 읽었으면 전체 제한 시간은 끝 — 프로필 읽기는 따로 짧게 잰다
          clearTimeout(deadline);
          // 가입을 마친 계정은 서버의 기본 프로필을 읽어 둔다 — 못 읽거나 늦어도 들어가고, 기기에 있던 값을 쓴다
          if (active && result.kind === 'ready') {
            const loaded = await loadProfileWithin(liveProfileDeps, PROFILE_LOAD_MS, controller.signal);
            if (active && loaded.kind === 'ok') useAppStore.getState().loadServerProfile(loaded.profile, loaded.photoIds, loaded.identity);
          }
          if (!active) return;
          if (result.kind === 'error') return reconnect();
          setOffline(false);
          if (result.kind === 'ready') return router.replace(result.destination);
          if (result.kind === 'pending') return router.replace(routeForStep(result.step));
          if (result.kind === 'guest' && entry !== 'login') return router.replace('/a02-intro');
          if (result.kind === 'suspended') return login('suspended');
          if (result.kind !== 'withdrawn') return login();
          // 남은 로그인을 지워야 다음에 켤 때 처음 온 사람처럼 시작한다
          await authStorage.clear().catch(() => undefined);
          router.replace({ pathname: '/a03-login', params: { mode: 'signup', notice: 'withdrawn' } });
        });
    }, entry === 'login' || attempt ? 0 : 1200);
    return () => {
      active = false; controller.abort();
      clearTimeout(deadline);
      clearTimeout(timer);
      clearTimeout(again);
    };
  }, [attempt, entry, returnTo, router]));

  return (
    <View style={[styles.container, { backgroundColor: t.bg }]}>
      <View
        pointerEvents="none"
        accessible={false}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={StyleSheet.absoluteFill}
      >
        <Image
          source={require('../../assets/brand/splash-pencil-wash.webp')}
          contentFit="fill"
          style={styles.texture}
        />
      </View>
      <Image
        source={require('../../assets/brand/prologue-wordmark-friendly.png')}
        accessibilityLabel="Prologue"
        contentFit="contain"
        style={styles.brand}
      />
      {(entry === 'login' || attempt > 0) && <ActivityIndicator color={t.sub} accessibilityLabel="가입 상태 확인 중" style={styles.spinner} />}
      {offline && <Toast message="연결이 불안정해요. 다시 연결하고 있어요." />}
    </View>
  );
}

const styles = StyleSheet.create({
  spinner: { marginTop: SPACE.l },
  container: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    overflow: 'hidden',
  },
  texture: { width: '100%', height: '100%' },
  brand: {
    width: 196,
    height: 54,
  },
});
