import { Image } from 'expo-image';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { ResumeProfileIntro } from '../../components/ResumeProfileIntro';
import { Button, Screen } from '../../components/ui';
import { api } from '../../lib/api';
import { authStorage } from '../../lib/auth-storage';
import { readSessionEntry, routeForStep, stepLabels, type SessionEntry } from '../../lib/onboarding-route';
import { TYPE, SPACE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

/**
 * A01 — Splash
 *
 * 재진입과 로그인 직후 모두 서버의 최신 가입 단계로 이어진다.
 */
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
    let active = true;
    setState(null);
    const controller = new AbortController();
    const deadline = setTimeout(() => {
      if (active) { active = false; setState({ kind: 'error' }); controller.abort(); }
    }, 12_000);
    const timer = setTimeout(() => {
      void readSessionEntry(authStorage.getAccessToken, token => api.getOnboardingStatus(token, controller.signal), returnTo)
        .then(result => {
          clearTimeout(deadline);
          if (!active) return;
          if (result.kind === 'ready') router.replace(result.destination);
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
    const step = state.kind === 'pending' ? state.step : undefined;
    const verify = step && routeForStep(step);
    const expired = state.kind === 'expired';
    const title = step ? stepLabels[step] : expired ? '다시 로그인해 주세요' : state.kind === 'denied' ? '계정 접근을 확인해 주세요' : '가입 상태를 불러오지 못했어요';
    const hint = verify ? '이 계정의 인증이 아직 완료되지 않았어요. 내 인증에서 진행 상태를 확인해 주세요.'
      : step ? '이 계정에 이전 가입 단계가 남아 있어요. 현재 앱에서는 이 단계를 진행할 수 없어요.'
      : expired ? '가입한 계정으로 다시 로그인하면 진행 중인 단계부터 이어져요.'
      : state.kind === 'denied' ? '현재 이 계정으로 서비스를 열 수 없어요.' : '연결 상태를 확인하고 다시 시도해 주세요.';
    return <Screen edges={['top', 'bottom']}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
        <Ionicons name={step ? 'person-circle-outline' : 'alert-circle-outline'} color={t.sub} size={30} />
        <Text accessibilityRole="header" style={[TYPE.title, { color: t.ink }]}>{title}</Text>
        {step === 'profile_intro' ? <ResumeProfileIntro onSaved={retry} onLogin={() => login()} /> : <>
          <Text style={[TYPE.supporting, { color: t.sub }]}>{hint}</Text>
          {verify && <View style={styles.action}><Button label="내 인증 보기" onPress={() => router.push(verify)} /></View>}
          <View style={styles.action}><Button variant={verify ? 'secondary' : 'primary'} label={expired ? '로그인' : '가입 상태 다시 확인'}
            onPress={expired ? () => login() : retry} /></View>
        </>}
        <Pressable accessibilityRole="button" style={styles.help} onPress={() => login(true)}>
          <Text style={[TYPE.action, { color: t.sub }]}>계정 접근 도움말</Text>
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
