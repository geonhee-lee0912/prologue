import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { availableConnectionTickets } from '../domain/letters';
import { withdrawAccount } from '../lib/account-session';
import { useAppStore } from '../state/app-store';
import { COLORS, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';
import { SettingsPage, SettingsGroup, SettingsRow } from './SettingsList';
import { Button } from './ui';

const AFTER_WITHDRAWAL = [
  '프로필과 사진은 더 이상 누구에게도 보이지 않아요.',
  '진행 중인 대화방은 상대 화면에서도 닫혀요.',
  '신고 기록처럼 법령상 보관해야 하는 정보는 정해진 기간 동안 보관돼요.',
  '언제든 다시 가입할 수 있지만 프로필과 대화는 이어지지 않아요.',
  '차단과 노쇼 기록은 다시 가입해도 이어져요. 확인 중인 일이 있으면 끝난 뒤에 가입할 수 있어요.',
];

/** 회원 탈퇴 — 이용 중인 항목을 먼저 보여 주고, 한 번 더 확인한 뒤 탈퇴한다. preview 는 개발용 예시 계정 초기화 */
export function Withdrawal({ preview }: { preview: boolean }) {
  const router = useRouter();
  const [step, setStep] = useState<'review' | 'confirm' | 'done'>('review');
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const state = useAppStore();
  const now = new Date();
  const tickets = availableConnectionTickets(state.tickets, state.letters, now, state.connections).length;
  const meetings = state.meetings.filter(m => Date.parse(m.date) > +now && state.connections.some(c => c.id === m.connectionId && !c.ended)).length;
  const home = () => router.dismissTo('/a01-splash');
  const close = () => router.canGoBack() ? router.back() : router.replace('/settings');

  async function withdraw() {
    if (preview) { state.loadScenario('firstRun'); setStep('done'); return; }
    setBusy(true);
    setFailed(false);
    let result: Awaited<ReturnType<typeof withdrawAccount>> = 'failed';
    try {
      result = await withdrawAccount();
    } finally {
      setBusy(false);
    }
    if (result === 'withdrawn') { state.resetAccountData(); setStep('done'); }
    else if (result === 'login') router.replace({ pathname: '/a03-login', params: { mode: 'login' } });
    else setFailed(true);
  }

  return <SettingsPage title="회원 탈퇴" back={step === 'done' ? home : step === 'confirm' ? () => setStep('review') : close}>
    {step === 'done' ? <View style={styles.body}>
      <Ionicons name="checkmark-circle-outline" size={32} color={COLORS.sub} />
      <Text accessibilityRole="header" style={TYPE.title}>{preview ? '탈퇴 미리보기를 마쳤어요' : '탈퇴했어요'}</Text>
      <Text style={styles.hint}>{preview ? '이 기기의 예시 프로필과 대화를 초기화했어요.' : '그동안 프롤로그와 함께해 주셔서 고마웠어요.'}</Text>
      <Button label="처음으로" onPress={home} />
    </View> : step === 'review' ? <>
      <View style={styles.body}><Text accessibilityRole="header" style={TYPE.title}>떠나기 전에 확인해 주세요</Text>
        <Text style={styles.hint}>프로필이 닫히고 진행 중인 소개와 연결이 끝나요.</Text></View>
      <SettingsGroup title="현재 이용 중인 항목">
        <SettingsRow label="멤버십" detail={state.galpiChatAccess === 'member' ? '이용 중' : '구독 없음'} onPress={() => router.push('/shop/membership')} />
        <SettingsRow label="사용 가능한 연결권" detail={tickets + '장'} onPress={() => router.push('/shop/wallet')} />
        <Text style={styles.summary}>예정된 약속  {meetings}건</Text>
        {state.galpiChatAccess === 'member' && <Text style={styles.hint}>자동 갱신 여부는 구독한 스토어에서 확인해 주세요.</Text>}
      </SettingsGroup>
      <View style={styles.body}><Button label="설정으로 돌아가기" onPress={close} />
        <Pressable accessibilityRole="button" onPress={() => setStep('confirm')} style={styles.dangerButton}><Text style={styles.danger}>탈퇴 계속하기</Text></Pressable></View>
    </> : <View style={styles.body}>
      <Text accessibilityRole="header" style={TYPE.title}>{preview ? '이 예시 계정을 초기화할까요?' : '정말 탈퇴할까요?'}</Text>
      {preview ? <Text style={styles.hint}>이 미리보기에서 작성한 내용을 지워요. 실제 계정이나 스토어 구독에는 영향이 없어요.</Text>
        : <View style={styles.list}>
          {AFTER_WITHDRAWAL.map(line => <Text key={line} style={styles.hint}>· {line}</Text>)}
          <Text style={styles.hint}>· 탈퇴는 되돌릴 수 없어요.</Text>
        </View>}
      {failed && <Text accessibilityRole="alert" style={styles.error}>탈퇴하지 못했어요. 잠시 뒤 다시 시도해 주세요.</Text>}
      <Button label="계정 유지하기" onPress={close} />
      <Pressable accessibilityRole="button" disabled={busy} style={styles.dangerButton} onPress={() => void withdraw()}>
        {busy ? <ActivityIndicator color={COLORS.danger} /> : <Text style={styles.danger}>{preview ? '예시 계정 초기화' : '탈퇴하기'}</Text>}
      </Pressable>
    </View>}
  </SettingsPage>;
}
const styles = StyleSheet.create({
  body: { padding: SPACE.xl, gap: SPACE.m },
  list: { gap: SPACE.xs },
  hint: { ...TYPE.supporting, color: COLORS.sub },
  error: { ...TYPE.supporting, color: COLORS.danger },
  danger: { ...TYPE.action, color: COLORS.danger },
  dangerButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  summary: { ...TYPE.body, color: COLORS.ink, paddingVertical: SPACE.m },
});
