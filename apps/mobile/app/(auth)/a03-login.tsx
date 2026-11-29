import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Alert, Modal, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../components/AppText';
import { SignupConsent } from '../../components/SignupConsent';
import { Button, Header, Screen } from '../../components/ui';
import { TYPE, COLORS, SPACE } from '../../theme/tokens';
import { ApiError, api, type IdentityInput } from '../../lib/api';
import { authStorage } from '../../lib/auth-storage';

/**
 * A03 — 로그인/가입
 *
 * MVP 모의 모드 (mock identity provider) 에서 사용자가 본인 인증 정보를 직접 입력해
 * 가입 흐름을 시연한다. PASS 계약 후엔 외부 WebView 로 대체.
 *
 * 네 가지 진입점:
 *  1) 본인 인증으로 가입 (휴대폰)
 *  2) 카카오로 가입 (mock kakao token)
 *  3) 휴대폰 OTP 로그인
 *  4) 카카오로 로그인
 */
export default function A03Login() {
  const router = useRouter();
  const { mode, returnTo, help } = useLocalSearchParams<{ mode?: string; returnTo?: string; help?: string }>();
  const [showHelp, setShowHelp] = useState(help === '1');

  // === 가입 폼 ===
  const [phoneNumber, setPhoneNumber] = useState('+821012345678');
  const [name, setName] = useState('홍길동');
  const [birthYear, setBirthYear] = useState('1992');
  const [gender, setGender] = useState<'male' | 'female'>('male');
  const [agreeTos, setAgreeTos] = useState(false);
  const [agreePrivacy, setAgreePrivacy] = useState(false);
  const [showIdentity, setShowIdentity] = useState(false);
  const [identityCancelled, setIdentityCancelled] = useState(false);

  // === OTP 로그인 ===
  const [otpPhone, setOtpPhone] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [otpSent, setOtpSent] = useState(false);

  const [busy, setBusy] = useState<string | null>(null);

  function notify(title: string, message: string) {
    if (Platform.OS === 'web') {
      window.alert(`${title}\n\n${message}`);
    } else {
      Alert.alert(title, message);
    }
  }

  async function onSignupPhone() {
    if (!agreeTos || !agreePrivacy) {
      notify('동의 필요', '필수 약관에 모두 동의해 주세요.');
      return;
    }
    setBusy('signup-phone');
    try {
      const { sessionId } = await api.identityStart();
      const input: IdentityInput = {
        phoneNumber,
        name,
        birthYear: Number(birthYear),
        gender,
      };
      const consents = [
        { type: 'terms_of_service', required: true, agreed: agreeTos, version: '2026-05' },
        { type: 'privacy_policy', required: true, agreed: agreePrivacy, version: '2026-05' },
      ];
      const res = await api.identityComplete(sessionId, input, consents);
      await authStorage.setTokens(res.accessToken, res.refreshToken);
      resumeSession();
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(null);
    }
  }

  async function onSignupKakao() {
    if (!agreeTos || !agreePrivacy) {
      notify('동의 필요', '필수 약관에 모두 동의해 주세요.');
      return;
    }
    setBusy('signup-kakao');
    try {
      const fakeKakaoToken = `mock_kakao_${Date.now()}`;
      const { sessionId } = await api.identityStart(fakeKakaoToken);
      const input: IdentityInput = {
        phoneNumber,
        name,
        birthYear: Number(birthYear),
        gender,
      };
      const consents = [
        { type: 'terms_of_service', required: true, agreed: agreeTos, version: '2026-05' },
        { type: 'privacy_policy', required: true, agreed: agreePrivacy, version: '2026-05' },
      ];
      const res = await api.identityComplete(sessionId, input, consents);
      // 카카오 토큰을 secure storage 에 저장해두면 이후 카카오로 로그인 검증 가능
      await authStorage.setTokens(res.accessToken, res.refreshToken);
      resumeSession();
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(null);
    }
  }

  function resumeSession() {
    router.replace({ pathname: '/a01-splash', params: { entry: 'login', ...(returnTo === 'verification' && { returnTo }) } });
  }

  async function onSendOtp() {
    setBusy('otp-send');
    try {
      await api.loginOtpSend(otpPhone);
      setOtpSent(true);
      notify('전송됨', '백엔드 콘솔에서 OTP 코드를 확인하세요 (mock SMS).');
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(null);
    }
  }

  async function onVerifyOtp() {
    setBusy('otp-verify');
    try {
      const res = await api.loginOtpVerify(otpPhone, otpCode);
      await authStorage.setTokens(res.accessToken, res.refreshToken);
      resumeSession();
    } catch (e) {
      handleError(e);
    } finally {
      setBusy(null);
    }
  }

  async function onLoginKakao() {
    notify(
      '안내',
      '이 데모에서는 "카카오로 가입" 시 사용한 토큰만 로그인됩니다. 새 가입을 원하면 위의 카카오로 가입 버튼을 사용하세요.',
    );
  }

  function handleError(e: unknown) {
    if (e instanceof ApiError) {
      notify(`오류 (${e.code})`, e.message);
    } else if (e instanceof Error) {
      notify('네트워크 오류', e.message);
    } else {
      notify('알 수 없는 오류', String(e));
    }
  }

  if (mode === 'signup') {
    const closeIdentity = () => { setShowIdentity(false); setIdentityCancelled(true); };
    return (
      <>
        <SignupConsent
          onBack={() => router.canGoBack() ? router.back() : router.replace('/a02-intro')}
          onContinue={() => { setIdentityCancelled(false); setShowIdentity(true); }}
          identityCancelled={identityCancelled}
        />
        <Modal visible={showIdentity} onRequestClose={closeIdentity} animationType="fade">
          <Screen edges={['top', 'bottom']}>
            <View style={styles.preview}>
              <Header title="본인인증" onBack={closeIdentity} />
              <View style={styles.previewBody}>
                <Text style={styles.previewText}>이 단계에서 외부 본인인증 페이지로 이동해요.</Text>
              </View>
              <View style={styles.previewFooter}>
                <Button label="다음" onPress={() => { setShowIdentity(false); router.push('/me/write-profile'); }} />
              </View>
            </View>
          </Screen>
        </Modal>
      </>
    );
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <Header title={mode === 'login' ? '로그인' : '계정'} onBack={() => router.canGoBack() ? router.back() : router.replace('/a02-intro')} />
    <ScrollView contentContainerStyle={styles.container}>
      <Text style={styles.title}>{mode === 'login' ? '프롤로그 로그인' : '프롤로그 시작하기'}</Text>
      <Text style={styles.subtitle}>본인 인증으로 시작하세요</Text>
      {mode === 'login' && <View style={styles.help}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: showHelp }} style={styles.helpButton}
          onPress={() => setShowHelp(value => !value)}>
          <Text style={styles.helpTitle}>로그인이 어려우세요?</Text>
          <Text style={styles.helpText}>{showHelp ? '접기' : '보기'}</Text>
        </Pressable>
        {showHelp && <View style={styles.helpBody}>
          <Text style={styles.helpTitle}>휴대폰 번호를 바꿨어요</Text>
          <Text style={styles.helpText}>가입한 번호로 인증 코드를 받을 수 있는지 먼저 확인해 주세요. 새 번호만으로 기존 계정에 로그인하거나 계정을 합칠 수는 없어요.</Text>
          <Text style={styles.helpTitle}>어떤 방법으로 가입했는지 모르겠어요</Text>
          <Text style={styles.helpText}>이미 로그인된 기기가 있다면 로그인을 유지해 주세요. 가입에 쓴 번호로 인증할 수 있을 때 아래에서 로그인을 이어갈 수 있어요.</Text>
        </View>}
      </View>}

      {/* 1. 가입 폼 (mock 본인 인증 입력) */}
      {mode !== 'login' ? <View style={styles.section}>
        <Text style={styles.sectionTitle}>본인 인증 (mock 입력)</Text>

        <Text style={styles.label}>휴대폰 번호 (+821012345678 형식)</Text>
        <TextInput
          style={styles.input}
          value={phoneNumber}
          onChangeText={setPhoneNumber}
          autoCapitalize="none"
          keyboardType="phone-pad"
          placeholder="+821012345678"
        />

        <Text style={styles.label}>이름</Text>
        <TextInput style={styles.input} value={name} onChangeText={setName} />

        <Text style={styles.label}>출생연도</Text>
        <TextInput
          style={styles.input}
          value={birthYear}
          onChangeText={setBirthYear}
          keyboardType="number-pad"
          maxLength={4}
        />

        <Text style={styles.label}>성별</Text>
        <View style={styles.row}>
          <GenderButton label="남성" active={gender === 'male'} onPress={() => setGender('male')} />
          <View style={{ width: 8 }} />
          <GenderButton
            label="여성"
            active={gender === 'female'}
            onPress={() => setGender('female')}
          />
        </View>

        <Pressable style={styles.checkboxRow} onPress={() => setAgreeTos(!agreeTos)}>
          <View style={[styles.checkbox, agreeTos && styles.checkboxOn]} />
          <Text style={styles.checkboxLabel}>[필수] 서비스 이용약관 동의</Text>
        </Pressable>
        <Pressable style={styles.checkboxRow} onPress={() => setAgreePrivacy(!agreePrivacy)}>
          <View style={[styles.checkbox, agreePrivacy && styles.checkboxOn]} />
          <Text style={styles.checkboxLabel}>[필수] 개인정보 처리방침 동의</Text>
        </Pressable>

        <Pressable
          style={[styles.primaryButton, busy === 'signup-phone' && styles.disabled]}
          disabled={busy !== null}
          onPress={onSignupPhone}
        >
          {busy === 'signup-phone' ? (
            <ActivityIndicator color="#FFF" />
          ) : (
            <Text style={styles.primaryButtonText}>본인 인증으로 가입</Text>
          )}
        </Pressable>

        <Pressable
          style={[styles.kakaoButton, busy === 'signup-kakao' && styles.disabled]}
          disabled={busy !== null}
          onPress={onSignupKakao}
        >
          {busy === 'signup-kakao' ? (
            <ActivityIndicator color="#3C1E1E" />
          ) : (
            <Text style={styles.kakaoButtonText}>카카오로 가입 (mock)</Text>
          )}
        </Pressable>
      </View> : null}

      {/* 2. 로그인 - OTP */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>이미 회원이신가요?</Text>
        <Text style={styles.label}>휴대폰 번호</Text>
        <TextInput
          style={styles.input}
          value={otpPhone}
          editable={busy === null}
          onChangeText={value => { setOtpPhone(value); setOtpCode(''); setOtpSent(false); }}
          accessibilityLabel="가입한 휴대폰 번호"
          placeholder="가입한 휴대폰 번호"
          keyboardType="phone-pad"
        />
        {!otpSent ? (
          <Pressable
            style={[styles.secondaryButton, busy === 'otp-send' && styles.disabled]}
            disabled={busy !== null || !otpPhone.trim()}
            onPress={onSendOtp}
          >
            {busy === 'otp-send' ? (
              <ActivityIndicator color="#1A1A1A" />
            ) : (
              <Text style={styles.secondaryButtonText}>OTP 코드 받기</Text>
            )}
          </Pressable>
        ) : (
          <>
            <Text style={styles.label}>OTP 코드 (백엔드 콘솔 확인)</Text>
            <TextInput
              style={styles.input}
              value={otpCode}
              onChangeText={setOtpCode}
              keyboardType="number-pad"
              maxLength={6}
            />
            <Pressable
              style={[styles.primaryButton, busy === 'otp-verify' && styles.disabled]}
              disabled={busy !== null}
              onPress={onVerifyOtp}
            >
              {busy === 'otp-verify' ? (
                <ActivityIndicator color="#FFF" />
              ) : (
                <Text style={styles.primaryButtonText}>로그인</Text>
              )}
            </Pressable>
          </>
        )}

        <Pressable style={[styles.kakaoButton, { marginTop: 12 }]} onPress={onLoginKakao}>
          <Text style={styles.kakaoButtonText}>카카오로 로그인 (mock)</Text>
        </Pressable>
      </View>

      <Text style={styles.footer}>
        ※ 이 화면은 MVP 모의(mock) 모드입니다. PASS/NICE 계약 후엔 외부 본인 인증 페이지로 대체됩니다.
      </Text>
    </ScrollView>
    </Screen>
  );
}

function GenderButton({
  label,
  active,
  onPress,
}: {
  label: string;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      style={[styles.genderButton, active && styles.genderButtonActive]}
      onPress={onPress}
    >
      <Text style={[styles.genderButtonText, active && styles.genderButtonTextActive]}>
        {label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  container: { padding: 20, paddingTop: 60, paddingBottom: 40, backgroundColor: '#FAFAFA' },
  help: { backgroundColor: COLORS.bg, borderRadius: 12, marginBottom: SPACE.l, paddingHorizontal: SPACE.l },
  helpButton: { minHeight: 48, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  helpTitle: { ...TYPE.action, color: COLORS.ink },
  helpText: { ...TYPE.supporting, color: COLORS.sub },
  helpBody: { gap: SPACE.s, paddingBottom: SPACE.l },
  preview: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  previewBody: { flex: 1, justifyContent: 'center', paddingHorizontal: SPACE.xl },
  previewText: { ...TYPE.body, color: COLORS.sub, textAlign: 'center' },
  previewFooter: { flexDirection: 'row', paddingHorizontal: SPACE.xl, paddingVertical: SPACE.l },
  title: { ...TYPE.hero, color: '#1A1A1A', marginBottom: 4 },
  subtitle: { ...TYPE.supporting, color: '#666', marginBottom: 24 },
  section: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: '#EAEAEA',
  },
  sectionTitle: { ...TYPE.heading, marginBottom: 12, color: '#1A1A1A' },
  label: { ...TYPE.supporting, color: '#555', marginTop: 8, marginBottom: 4 },
  input: {
    ...TYPE.body,
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: '#FFF',
  },
  row: { flexDirection: 'row' },
  genderButton: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#DDD',
    alignItems: 'center',
    backgroundColor: '#FFF',
  },
  genderButtonActive: { borderColor: '#1A1A1A', backgroundColor: '#1A1A1A' },
  genderButtonText: { ...TYPE.supporting, color: '#555' },
  genderButtonTextActive: { color: '#FFF', fontWeight: '600' },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginTop: 10,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: '#999',
    marginRight: 8,
  },
  checkboxOn: { backgroundColor: '#1A1A1A', borderColor: '#1A1A1A' },
  checkboxLabel: { ...TYPE.supporting, color: '#333' },
  primaryButton: {
    backgroundColor: COLORS.mark,
    borderRadius: 8,
    paddingVertical: 12,
    marginTop: 16,
    alignItems: 'center',
  },
  primaryButtonText: { ...TYPE.primaryButton, textAlign: 'center', color: COLORS.onMark },
  secondaryButton: {
    backgroundColor: '#F0F0F0',
    borderRadius: 8,
    paddingVertical: 12,
    marginTop: 12,
    alignItems: 'center',
  },
  secondaryButtonText: { ...TYPE.action, color: '#1A1A1A' },
  kakaoButton: {
    backgroundColor: '#FEE500',
    borderRadius: 8,
    paddingVertical: 12,
    marginTop: 8,
    alignItems: 'center',
  },
  kakaoButtonText: { ...TYPE.action, color: '#3C1E1E' },
  disabled: { opacity: 0.5 },
  footer: { ...TYPE.caption, color: COLORS.sub, textAlign: 'center', marginTop: 8 },
});
