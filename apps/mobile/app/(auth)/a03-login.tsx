import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { ActivityIndicator, Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { IdentityIntro } from '../../components/IdentityIntro';
import { MockAccountPicker } from '../../components/MockAccountPicker';
import { MockIdentitySheet } from '../../components/MockIdentitySheet';
import { SignupConsent } from '../../components/SignupConsent';
import { IconButton, Screen } from '../../components/ui';
import { ApiError, api } from '../../lib/api';
import { authStorage } from '../../lib/auth-storage';
import type { MockIdentityInput } from '../../lib/identity-verification';
import { finishIdentity, startSignup, type SignupDeps } from '../../lib/signup-server';
import { isDevBuild, socialAuth, type SocialCredential, type SocialProvider } from '../../lib/social-auth';
import { useAppStore } from '../../state/app-store';
import { COLORS, RADIUS, SPACE, TYPE } from '../../theme/tokens';

/** 고른 계정 — 약관 화면으로 넘어가도 본인인증 시작 때까지 들고 있는다. 앱을 새로 열면 다시 고른다 */
let pendingCredential: SocialCredential | null = null;

const signupDeps: SignupDeps = {
  api,
  setTokens: (accessToken, refreshToken) => authStorage.setTokens(accessToken, refreshToken),
  setIdentityResult: result => useAppStore.getState().setIdentityResult(result),
  resetAccount: () => useAppStore.getState().resetAccountData(),
};

const ALREADY_JOINED = ['이미 가입한 계정이 있어요', '그 계정으로 들어갈게요.'] as const;

/**
 * A03 — 로그인·가입
 *
 * 카카오·Apple 계정으로 들어온다 (운영자 결정 2026-12-06). 카카오 로그인을 두면 App Store 심사 지침 4.8에 따라 Apple 로그인도 같은 높이로 둔다.
 * 가입은 계정 선택 → 약관 동의(step=consent) → 본인인증 → 기본 프로필 순서다 (가입 연결 설계 6.2).
 * 고른 계정으로 먼저 로그인해 보고, 가입한 적이 없을 때만 약관으로 간다.
 * 개발 빌드에서는 테스트 계정·모의 본인인증 화면을 쓴다. 실제 카카오·Apple·본인인증 업체는 운영자 승인 뒤 연결한다.
 */
export default function A03Login() {
  const router = useRouter();
  const { mode, step, returnTo, help, notice } = useLocalSearchParams<{ mode?: string; step?: string; returnTo?: string; help?: string; notice?: string }>();
  const signup = mode === 'signup';
  const [showHelp, setShowHelp] = useState(help === '1');
  const [picker, setPicker] = useState<SocialProvider | null>(null);
  const [identityStage, setIdentityStage] = useState<'closed' | 'intro' | 'mock'>('closed');
  const [identityCancelled, setIdentityCancelled] = useState(false);
  const [identityError, setIdentityError] = useState<string | null>(null);
  const [busy, setBusy] = useState<SocialProvider | 'identity' | null>(null);
  const sessionId = useRef<string | null>(null);

  function notify(title: string, message: string) {
    if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
    else Alert.alert(title, message);
  }

  const goBack = () => router.canGoBack() ? router.back() : router.replace('/a02-intro');
  const toSplash = () => router.replace({ pathname: '/a01-splash', params: { entry: 'login', ...(returnTo === 'verification' && { returnTo }) } });
  const toSuspended = () => router.replace({ pathname: '/a03-login', params: { mode: 'login', notice: 'suspended' } });

  function onSocial(provider: SocialProvider) {
    if (isDevBuild()) return setPicker(provider);
    void continueWith(provider);
  }

  async function continueWith(provider: SocialProvider, testAccount?: number) {
    setPicker(null);
    setBusy(provider);
    try {
      const credential = await socialAuth.signIn(provider, testAccount);
      const next = await startSignup(signupDeps, credential);
      if (next.kind === 'loggedIn') {
        if (signup) notify(...ALREADY_JOINED);
        return toSplash();
      }
      if (next.kind === 'suspended') return toSuspended();
      pendingCredential = credential;
      sessionId.current = null;
      router.push({ pathname: '/a03-login', params: { mode: 'signup', step: 'consent' } });
    } catch {
      notify('로그인하지 못했어요', '잠시 뒤 다시 시도해 주세요.');
    } finally {
      setBusy(null);
    }
  }

  function closeIdentity() {
    setIdentityStage('closed');
    setIdentityCancelled(true);
    setIdentityError(null);
  }

  function startIdentity() {
    if (!pendingCredential) {
      setIdentityStage('closed');
      notify('계정을 다시 골라 주세요', '가입할 계정을 고른 뒤 본인인증을 이어 갈게요.');
      return router.replace({ pathname: '/a03-login', params: { mode: 'signup' } });
    }
    if (!isDevBuild()) return notify('본인인증 준비 중', '본인인증 업체를 연결한 뒤 열려요.');
    setIdentityStage('mock');
  }

  async function onIdentityDone(input: MockIdentityInput) {
    setBusy('identity');
    setIdentityError(null);
    try {
      if (!sessionId.current) {
        sessionId.current = (await api.identityStart(pendingCredential ?? undefined)).sessionId;
      }
      const result = await finishIdentity(signupDeps, { sessionId: sessionId.current, input, checked: useAppStore.getState().signupChecked });
      if (result.kind === 'ok') {
        pendingCredential = null;
        sessionId.current = null;
        setIdentityStage('closed');
        if (result.isNewUser) return router.replace('/me/write-profile');
        notify(...ALREADY_JOINED);
        return router.replace('/a01-splash');
      }
      if (result.kind === 'network') return setIdentityError('연결이 불안정해요. 다시 시도해 주세요.');
      sessionId.current = null;
      setIdentityStage('closed');
      if (result.kind === 'suspended') return toSuspended();
      if (result.kind === 'onHold') return notify('아직 다시 가입할 수 없어요', '확인할 것이 남아 있어요. 확인이 끝나면 다시 가입할 수 있어요.');
      if (result.kind === 'underage') return notify('가입할 수 없어요', '만 19세 이상만 가입할 수 있어요.');
      if (result.kind === 'expired') return notify('본인인증 시간이 지났어요', '다시 시작해 주세요.');
      notify('가입하지 못했어요', '잠시 뒤 다시 시도해 주세요.');
    } catch (e) {
      // 본인인증 시작이 안 된 경우 — 연결 문제면 입력은 그대로 두고 다시 시도한다
      if (!(e instanceof ApiError)) return setIdentityError('연결이 불안정해요. 다시 시도해 주세요.');
      setIdentityStage('closed');
      notify('가입하지 못했어요', '잠시 뒤 다시 시도해 주세요.');
    } finally {
      setBusy(null);
    }
  }

  if (signup && step === 'consent') {
    return (
      <>
        <SignupConsent
          onBack={() => router.canGoBack() ? router.back() : router.replace({ pathname: '/a03-login', params: { mode: 'signup' } })}
          onContinue={() => { setIdentityCancelled(false); setIdentityStage('intro'); }}
          identityCancelled={identityCancelled}
        />
        <Modal visible={identityStage !== 'closed'} onRequestClose={closeIdentity} animationType="fade">
          {identityStage === 'mock'
            ? <MockIdentitySheet busy={busy === 'identity'} error={identityError} onBack={closeIdentity} onDone={onIdentityDone} />
            : <IdentityIntro onBack={closeIdentity} onStart={startIdentity} />}
        </Modal>
      </>
    );
  }

  // 그림 없이 왼쪽 정렬 제목·설명, 아래 계정 버튼 (운영자 2차 검토 2026-12-06)
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.screen}>
        <View style={styles.top}><IconButton name="chevron-back" label="뒤로" onPress={goBack} /></View>
        <ScrollView contentContainerStyle={styles.body}>
          <Text accessibilityRole="header" style={styles.title}>{signup ? '프롤로그를\n시작해 볼까요' : '다시 만나서\n반가워요'}</Text>
          <Text style={styles.subtitle}>
            {signup ? '가입할 계정을 골라 주세요.\n다음에 로그인할 때도 같은 계정을 써요.' : '가입할 때 고른 계정으로 로그인해 주세요.'}
          </Text>
          {notice === 'suspended' && <View accessibilityRole="alert" style={styles.helpBody}>
            <Text style={styles.helpTitle}>이용이 정지된 계정이에요</Text>
            <Text style={styles.helpText}>다시 확인이 필요하면 문의해 주세요. 운영팀이 읽고 답해 드려요.</Text>
            <Pressable accessibilityRole="button" style={styles.inquiry} onPress={() => router.push('/my/inquiry?kind=account')}>
              <Text style={styles.helpTitle}>문의하기</Text>
              <Ionicons name="chevron-forward" size={16} color={COLORS.ink} />
            </Pressable>
          </View>}
          {notice === 'withdrawn' && <View accessibilityRole="alert" style={styles.helpBody}>
            <Text style={styles.helpTitle}>탈퇴한 계정이에요</Text>
            <Text style={styles.helpText}>다시 가입하면 새 프로필로 시작해요.</Text>
          </View>}
          {!signup && showHelp && <View style={styles.helpBody}>
            <Text style={styles.helpTitle}>어떤 계정으로 가입했는지 모르겠어요</Text>
            <Text style={styles.helpText}>카카오와 Apple 중 가입할 때 고른 쪽으로 로그인해 주세요. 휴대폰 번호 하나로는 계정을 하나만 만들 수 있어서, 다른 쪽으로 새로 가입할 수는 없어요.</Text>
          </View>}
        </ScrollView>
        <View style={styles.footer}>
          <SocialButton provider="kakao" busy={busy} onPress={onSocial} />
          <SocialButton provider="apple" busy={busy} onPress={onSocial} />
          {signup ? <View style={styles.note} /> : <Pressable accessibilityRole="button" accessibilityState={{ expanded: showHelp }} style={styles.note}
            onPress={() => setShowHelp(value => !value)}>
            <Text style={[styles.noteText, styles.helpLink]}>로그인이 어려우세요?</Text>
          </Pressable>}
        </View>
      </View>
      <Modal visible={picker !== null} onRequestClose={() => setPicker(null)} animationType="fade">
        {picker && <MockAccountPicker provider={picker} onBack={() => setPicker(null)} onPick={n => void continueWith(picker, n)} />}
      </Modal>
    </Screen>
  );
}

/**
 * 제공사 버튼은 각 사 가이드의 색과 공식 그림을 그대로 쓴다 — 앱의 흰색·코랄 규칙의 예외 (출처: docs/previews/brand/asset-provenance.md).
 * Apple 로고 파일은 여백째 버튼 높이에 맞추고 자르지 않는다(바탕 네모만 뺐다)
 */
const SOCIAL_HEIGHT = 52;
/** Apple 로고 파일(31×44)을 버튼 높이에 맞춘 폭. 두 그림의 가운데를 이 폭에 맞춘다 */
const SOCIAL_ICON_WIDTH = SOCIAL_HEIGHT * 31 / 44;
const PROVIDERS = {
  kakao: { label: '카카오로 계속하기', icon: require('../../assets/login/kakao-symbol.svg'), iconHeight: 18, background: '#FEE500', text: 'rgba(0,0,0,0.85)' },
  apple: { label: 'Apple로 계속하기', icon: require('../../assets/login/apple-logo-white.svg'), iconHeight: SOCIAL_HEIGHT, background: '#000000', text: '#FFFFFF' },
} as const;

function SocialButton({ provider, busy, onPress }: {
  provider: SocialProvider;
  busy: SocialProvider | 'identity' | null;
  onPress: (provider: SocialProvider) => void;
}) {
  const { label, icon, iconHeight, background, text } = PROVIDERS[provider];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy !== null}
      onPress={() => onPress(provider)} style={[styles.social, { backgroundColor: background }]}>
      {busy === provider ? <ActivityIndicator color={text} /> : <>
        <View style={styles.socialIcon}><Image accessible={false} source={icon} contentFit="contain" style={{ width: SOCIAL_ICON_WIDTH, height: iconHeight }} /></View>
        <Text style={[styles.socialText, { color: text }]}>{label}</Text>
      </>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  top: { flexDirection: 'row', paddingHorizontal: SPACE.s, paddingTop: SPACE.s },
  body: { paddingHorizontal: SPACE.xl, paddingTop: SPACE.xl, paddingBottom: SPACE.xl },
  title: { ...TYPE.hero, color: COLORS.ink, letterSpacing: -1 },
  subtitle: { ...TYPE.body, color: COLORS.sub, marginTop: SPACE.s },
  helpBody: { gap: SPACE.xs, marginTop: SPACE.xl, padding: SPACE.l, borderRadius: RADIUS.chip, backgroundColor: COLORS.fill },
  helpTitle: { ...TYPE.action, color: COLORS.ink },
  helpText: { ...TYPE.supporting, color: COLORS.sub },
  inquiry: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, alignSelf: 'flex-start' },
  footer: { gap: SPACE.s, paddingHorizontal: SPACE.xl, paddingTop: SPACE.m, paddingBottom: SPACE.s },
  social: {
    height: SOCIAL_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    borderRadius: RADIUS.chip, paddingHorizontal: SPACE.l,
  },
  socialIcon: { position: 'absolute', left: SPACE.s, top: 0, bottom: 0, justifyContent: 'center' },
  socialText: TYPE.primaryButton,
  note: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: SPACE.xs },
  noteText: { ...TYPE.supporting, color: COLORS.sub },
  helpLink: { textDecorationLine: 'underline' },
});
