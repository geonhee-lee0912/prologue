import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { Button, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { loadProfileWithin } from '../../lib/profile-server';
import { liveProfileDeps } from '../../lib/profile-server-live';
import { useAppStore } from '../../state/app-store';
import { authStorage } from '../../lib/auth-storage';
import { readSessionEntry, routeForStep, type SessionEntry } from '../../lib/onboarding-route';
import { TYPE, SPACE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

/**
 * A01 — Splash
 *
 * 재진입과 로그인 직후 모두 서버의 최신 가입 단계로 이어진다.
 */
/** 스플래시에서 서버 프로필을 기다리는 최대 시간 — 넘으면 기기 값으로 들어간다 */
const PROFILE_LOAD_MS = 5_000;

export default function A01Splash() {
  const router = useRouter();
  const t = useTheme();
  const { entry, returnTo } = useLocalSearchParams<{ entry?: string; returnTo?: string }>();
  const [attempt, setAttempt] = useState(0);
  const [state, setState] = useState<SessionEntry | null>(null);
  const retry = () => setAttempt(value => value + 1);
  const login = (help = false) => router.replace({ pathname: '/a03-login', params: {
    mode: 'login', ...(returnTo === 'verification' && { returnTo }), ...(help && { help: '1' }),
  } });

  useFocusEffect(useCallback(() => {
    // 로그인하다가 정지된 계정임을 알았다 — 토큰이 없으니 서버에 다시 묻지 않는다
    if (entry === 'suspended') return setState({ kind: 'suspended' });
    let active = true;
    setState(null);
    const controller = new AbortController();
    const deadline = setTimeout(() => {
      if (active) { active = false; setState({ kind: 'error' }); controller.abort(); }
    }, 12_000);
    const timer = setTimeout(() => {
      void readSessionEntry(authStorage.getAccessToken, token => api.getOnboardingStatus(token, controller.signal), returnTo)
        .then(async result => {
          // 가입 상태를 읽었으면 전체 제한 시간은 끝 — 프로필 읽기는 따로 짧게 잰다
          clearTimeout(deadline);
          // 가입을 마친 계정은 서버의 기본 프로필을 읽어 둔다 — 못 읽거나 늦어도 들어가고, 기기에 있던 값을 쓴다
          if (active && result.kind === 'ready') {
            const loaded = await loadProfileWithin(liveProfileDeps, PROFILE_LOAD_MS, controller.signal);
            if (active && loaded.kind === 'ok') useAppStore.getState().loadServerProfile(loaded.profile, loaded.photoIds, loaded.identity);
          }
          if (!active) return;
          if (result.kind === 'ready') router.replace(result.destination);
          else if (result.kind === 'pending') router.replace(routeForStep(result.step));
          else if (result.kind === 'guest' && entry !== 'login') router.replace('/a02-intro');
          else setState(result.kind === 'guest' ? { kind: 'expired' } : result);
        });
    }, entry === 'login' || attempt ? 0 : 1200);
    return () => {
      active = false; controller.abort();
      clearTimeout(deadline);
      clearTimeout(timer);
    };
  }, [attempt, entry, returnTo, router]));

  if (state) {
    const expired = state.kind === 'expired', suspended = state.kind === 'suspended';
    const title = expired ? '다시 로그인해 주세요' : suspended ? '이용이 정지된 계정이에요' : state.kind === 'denied' ? '계정 접근을 확인해 주세요' : '가입 상태를 불러오지 못했어요';
    const hint = expired ? '가입한 계정으로 다시 로그인하면 진행 중인 단계부터 이어져요.'
      : suspended ? '지금은 이 계정으로 프롤로그를 쓸 수 없어요. 다시 확인이 필요하면 문의해 주세요. 운영팀이 읽고 답해 드려요.'
      : state.kind === 'denied' ? '현재 이 계정으로 서비스를 열 수 없어요.' : '연결 상태를 확인하고 다시 시도해 주세요.';
    return <Screen edges={['top', 'bottom']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
        <Ionicons name="alert-circle-outline" color={t.sub} size={30} />
        <Text accessibilityRole="header" style={[TYPE.title, { color: t.ink }]}>{title}</Text>
        <Text style={[TYPE.supporting, { color: t.sub }]}>{hint}</Text>
        <View style={styles.action}><Button label={expired ? '로그인' : suspended ? '문의하기' : '가입 상태 다시 확인'}
          onPress={expired ? () => login() : suspended ? () => router.push('/my/inquiry?kind=account') : retry} /></View>
        <Pressable accessibilityRole="button" style={styles.help} onPress={() => login(!suspended)}>
          <Text style={[TYPE.action, { color: t.sub }]}>{suspended ? '다른 계정으로 로그인' : '계정 접근 도움말'}</Text>
        </Pressable>
      </ScrollView>
    </Screen>;
  }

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
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flexGrow: 1, justifyContent: 'center', padding: SPACE.xl, gap: SPACE.m, width: '100%', maxWidth: 500, alignSelf: 'center' },
  spinner: { marginTop: SPACE.l }, help: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  action: { flexDirection: 'row' },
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
