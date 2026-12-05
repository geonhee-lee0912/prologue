import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { SettingsGroup, SettingsPage } from '../../components/SettingsList';
import { Button, type IconName } from '../../components/ui';
import { fetchVerificationState, verificationLabels, verificationStatus, type VerificationKind, type VerificationState } from '../../domain/verification-display';
import { api, type MyVerifications } from '../../lib/api';
import { authStorage } from '../../lib/auth-storage';
import { COLORS, SPACE, TYPE } from '../../theme/tokens';

const checks: { kind: VerificationKind; name: string; icon: IconName; hint: string }[] = [
  { kind: 'identity', name: '본인인증', icon: 'person-circle-outline', hint: '가입할 때 진행한 본인인증의 결과예요.' },
  { kind: 'face', name: '얼굴 인증', icon: 'scan-outline', hint: '프로필 사진과 본인의 얼굴을 확인해요.' },
  { kind: 'employment', name: '재직 인증', icon: 'briefcase-outline', hint: '재직 여부를 확인하는 선택 인증이에요.' },
];
const dateFormat = new Intl.DateTimeFormat('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' });

function VerificationRow({ check, data }: { check: typeof checks[number]; data?: MyVerifications }) {
  const [expanded, setExpanded] = useState(false);
  const status = data && verificationStatus(data, check.kind);
  const date = data && { identity: data.identityVerifiedAt, face: data.faceVerifiedAt, employment: data.employmentVerifiedAt }[check.kind];
  const completedDate = status === 'verified' && date && Number.isFinite(Date.parse(date)) ? dateFormat.format(new Date(date)) : null;
  return <View>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} style={styles.row}
      onPress={() => setExpanded(value => !value)}>
      <Ionicons accessible={false} name={check.icon} size={21} color={COLORS.sub} />
      <Text style={styles.rowLabel}>{check.name}</Text>
      <Text style={[styles.value, status === 'verified' && styles.verified]}>
        {status ? verificationLabels[status] : '로그인 후 확인'}
      </Text>
      <Ionicons accessible={false} name={expanded ? 'chevron-up' : 'chevron-down'} size={15} color={COLORS.sub} />
    </Pressable>
    {expanded && <View style={styles.detail}>
      <Text style={styles.hint}>{check.hint}</Text>
      {completedDate && <Text style={styles.hint}>{completedDate}에 확인했어요.</Text>}
      {status === 'pending' && <Text style={styles.hint}>제출한 내용을 확인하고 있어요.</Text>}
      {status === 'rejected' && <Text style={styles.hint}>제출한 내용으로 확인하기 어려웠어요. 도움이 필요하면 고객센터에 문의해 주세요.</Text>}
    </View>}
  </View>;
}

export default function Verifications() {
  const router = useRouter();
  const { entry } = useLocalSearchParams<{entry?: string}>();
  const [state, setState] = useState<VerificationState>({ kind: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    const controller = new AbortController();
    setState({ kind: 'loading' });
    const timeout = setTimeout(() => {
      if (active) setState({ kind: 'error' });
      active = false;
      controller.abort();
    }, 12_000);
    void fetchVerificationState(authStorage.getAccessToken, token => api.getMyVerifications(token, controller.signal)).then(result => {
      if (active) setState(result);
      clearTimeout(timeout);
    });
    return () => { active = false; clearTimeout(timeout); controller.abort(); };
  }, [attempt]));

  const goBack = () => router.canGoBack() ? router.back() : router.replace(entry === 'onboarding' ? '/a01-splash' : '/settings');
  const login = () => router.push({ pathname: '/a03-login', params: { mode: 'login', returnTo: 'verification' } });
  return <SettingsPage title="내 인증" back={goBack}>
    {state.kind === 'loading' ? <View style={styles.notice}>
      <ActivityIndicator accessibilityLabel="인증 상태 불러오는 중" color={COLORS.ink} />
    </View> : state.kind === 'expired' || state.kind === 'error' ? <View style={styles.notice}>
      <Ionicons name="alert-circle-outline" size={28} color={COLORS.sub} />
      <Text accessibilityRole="header" style={styles.title}>{state.kind === 'expired' ? '다시 로그인해 주세요' : '인증 상태를 불러오지 못했어요'}</Text>
      <View style={styles.action}><Button variant="secondary" label={state.kind === 'expired' ? '로그인' : '다시 불러오기'}
        onPress={state.kind === 'expired' ? login : () => setAttempt(value => value + 1)} /></View>
    </View> : <>
      <SettingsGroup title="가입 인증"><VerificationRow check={checks[0]} data={state.kind === 'loaded' ? state.data : undefined} /></SettingsGroup>
      <SettingsGroup title="추가 인증">{checks.slice(1).map(check =>
        <VerificationRow key={check.kind} check={check} data={state.kind === 'loaded' ? state.data : undefined} />)}</SettingsGroup>
      {state.kind === 'guest' && <View style={styles.footer}><Button variant="secondary" label="로그인하고 내 인증 확인" onPress={login} /></View>}
      {entry !== 'onboarding' && state.kind === 'loaded' && (state.data.employmentVerificationStatus === 'rejected' || state.data.faceMatchStatus === 'rejected')
        && <View style={styles.notice}><Button variant="secondary" label="고객센터" onPress={() => router.push('/my/help')} /></View>}
      {entry === 'onboarding' && <View style={styles.footer}><Button variant="secondary" label="가입 상태 다시 확인" onPress={goBack} /></View>}
    </>}
  </SettingsPage>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 58, gap: SPACE.s, paddingVertical: SPACE.s },
  rowLabel: { ...TYPE.body, flex: 1, color: COLORS.ink },
  value: { ...TYPE.supporting, color: COLORS.sub }, verified: { color: COLORS.ink },
  detail: { padding: SPACE.m, marginBottom: SPACE.s, gap: SPACE.xs, backgroundColor: COLORS.fill, borderRadius: 12 },
  hint: { ...TYPE.supporting, color: COLORS.sub },
  notice: { paddingHorizontal: SPACE.l, paddingVertical: SPACE.xl, alignItems: 'center', gap: SPACE.m },
  title: { ...TYPE.label, color: COLORS.ink, textAlign: 'center' },
  action: { flexDirection: 'row', alignSelf: 'stretch' },
  footer: { paddingHorizontal: SPACE.l, paddingVertical: SPACE.xl, flexDirection: 'row' },
});
