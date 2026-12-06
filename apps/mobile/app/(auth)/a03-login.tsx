import { Ionicons } from '@expo/vector-icons';
import { ErrorCode } from '@prologue/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { IdentityIntro } from '../../components/IdentityIntro';
import { SignupConsent } from '../../components/SignupConsent';
import { Header, Screen } from '../../components/ui';
import { ApiError, api } from '../../lib/api';
import { authStorage } from '../../lib/auth-storage';
import { socialAuth, type SocialProvider } from '../../lib/social-auth';
import { COLORS, RADIUS, SPACE, TYPE } from '../../theme/tokens';

/**
 * A03 — 로그인·가입
 *
 * 카카오·Apple 계정으로 들어온다 (운영자 결정 2026-12-06). 카카오 로그인을 두면 App Store 심사 지침 4.8에 따라 Apple 로그인도 같은 높이로 둔다.
 * 가입은 계정 선택 → 약관 동의(step=consent) → 본인인증 안내 → 기본 프로필 순서다.
 * 로그인에서 카카오로 가입한 적이 없다고 나오면 가입으로 넘어간다. Apple 은 서버 창구가 아직 없다.
 */
export default function A03Login() {
  const router = useRouter();
  const { mode, step, returnTo, help } = useLocalSearchParams<{ mode?: string; step?: string; returnTo?: string; help?: string }>();
  const signup = mode === 'signup';
  const [showHelp, setShowHelp] = useState(help === '1');
  const [showIdentity, setShowIdentity] = useState(false);
  const [identityCancelled, setIdentityCancelled] = useState(false);
  const [busy, setBusy] = useState<SocialProvider | null>(null);

  function notify(title: string, message: string) {
    if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
    else Alert.alert(title, message);
  }

  const goBack = () => router.canGoBack() ? router.back() : router.replace('/a02-intro');
  const toConsent = () => router.push({ pathname: '/a03-login', params: { mode: 'signup', step: 'consent' } });

  async function onSocial(provider: SocialProvider) {
    setBusy(provider);
    try {
      // 실제 연결 때 이 자격을 본인인증 시작(identityStart)에 넘겨 계정에 잇는다
      const credential = await socialAuth.signIn(provider);
      if (signup) return toConsent();
      if (provider === 'apple') {
        notify('Apple 로그인 준비 중', '서버에 Apple 로그인 창구를 만든 뒤 열려요.');
        return;
      }
      const res = await api.loginKakao(credential.token);
      await authStorage.setTokens(res.accessToken, res.refreshToken);
      router.replace({ pathname: '/a01-splash', params: { entry: 'login', ...(returnTo === 'verification' && { returnTo }) } });
    } catch (e) {
      if (e instanceof ApiError && e.code === ErrorCode.KAKAO_NOT_REGISTERED) return toConsent();
      notify('로그인하지 못했어요', '잠시 뒤 다시 시도해 주세요.');
    } finally {
      setBusy(null);
    }
  }

  if (signup && step === 'consent') {
    const closeIdentity = () => { setShowIdentity(false); setIdentityCancelled(true); };
    return (
      <>
        <SignupConsent
          onBack={() => router.canGoBack() ? router.back() : router.replace({ pathname: '/a03-login', params: { mode: 'signup' } })}
          onContinue={() => { setIdentityCancelled(false); setShowIdentity(true); }}
          identityCancelled={identityCancelled}
        />
        <Modal visible={showIdentity} onRequestClose={closeIdentity} animationType="fade">
          {/* 실제 인증 업체 연결 전에는 "본인인증 하기"가 업체 화면 대신 바로 프로필 작성으로 간다 */}
          <IdentityIntro onBack={closeIdentity} onStart={() => { setShowIdentity(false); router.push('/me/write-profile'); }} />
        </Modal>
      </>
    );
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.screen}>
        <Header title={signup ? '시작하기' : '로그인'} onBack={goBack} />
        <ScrollView contentContainerStyle={styles.body}>
          <Text accessibilityRole="header" style={styles.title}>
            {signup ? '가입할 계정을\n골라 주세요' : '가입한 계정으로\n로그인해 주세요'}
          </Text>
          <Text style={styles.subtitle}>
            {signup ? '다음에 로그인할 때도 같은 계정을 써요.' : '처음 가입할 때 고른 계정이에요.'}
          </Text>
          {!signup && <View style={styles.help}>
            <Pressable accessibilityRole="button" accessibilityState={{ expanded: showHelp }} style={styles.helpButton}
              onPress={() => setShowHelp(value => !value)}>
              <Text style={styles.helpTitle}>로그인이 어려우세요?</Text>
              <Ionicons name={showHelp ? 'chevron-up' : 'chevron-down'} size={20} color={COLORS.sub} />
            </Pressable>
            {showHelp && <View style={styles.helpBody}>
              <Text style={styles.helpTitle}>어떤 계정으로 가입했는지 모르겠어요</Text>
              <Text style={styles.helpText}>카카오와 Apple 중 가입할 때 고른 쪽으로 로그인해 주세요. 휴대폰 번호 하나로는 계정을 하나만 만들 수 있어서, 다른 쪽으로 새로 가입할 수는 없어요.</Text>
            </View>}
          </View>}
        </ScrollView>
        <View style={styles.footer}>
          <SocialButton provider="kakao" busy={busy} onPress={onSocial} />
          <SocialButton provider="apple" busy={busy} onPress={onSocial} />
        </View>
      </View>
    </Screen>
  );
}

/**
 * 제공사 버튼은 각 사 가이드의 색을 따른다 — 앱의 흰색·코랄 규칙의 예외.
 * 카카오 말풍선은 공식 심볼 파일을 받기 전 임시 아이콘이다
 */
const PROVIDERS = {
  kakao: { label: '카카오로 계속하기', icon: 'chatbubble', background: '#FEE500', text: 'rgba(0,0,0,0.85)' },
  apple: { label: 'Apple로 계속하기', icon: 'logo-apple', background: '#000000', text: '#FFFFFF' },
} as const;

function SocialButton({ provider, busy, onPress }: {
  provider: SocialProvider;
  busy: SocialProvider | null;
  onPress: (provider: SocialProvider) => void;
}) {
  const { label, icon, background, text } = PROVIDERS[provider];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy !== null}
      onPress={() => onPress(provider)} style={[styles.social, { backgroundColor: background }]}>
      {busy === provider ? <ActivityIndicator color={text} /> : <>
        <Ionicons name={icon} size={20} color={text} style={styles.socialIcon} />
        <Text style={[styles.socialText, { color: text }]}>{label}</Text>
      </>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  body: { paddingHorizontal: SPACE.xl, paddingTop: 40, paddingBottom: SPACE.xl },
  title: { ...TYPE.hero, color: COLORS.ink },
  subtitle: { ...TYPE.supporting, color: COLORS.sub, marginTop: SPACE.s },
  help: { marginTop: 32, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.line },
  helpButton: { minHeight: 48, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  helpTitle: { ...TYPE.action, color: COLORS.ink },
  helpText: { ...TYPE.supporting, color: COLORS.sub },
  helpBody: { gap: SPACE.xs, paddingBottom: SPACE.l },
  footer: { gap: SPACE.s, paddingHorizontal: SPACE.xl, paddingVertical: SPACE.l },
  social: {
    minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    borderRadius: RADIUS.chip, paddingHorizontal: SPACE.l,
  },
  socialIcon: { position: 'absolute', left: SPACE.l },
  socialText: TYPE.primaryButton,
});
