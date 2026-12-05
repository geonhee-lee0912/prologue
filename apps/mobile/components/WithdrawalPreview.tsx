import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { availableConnectionTickets } from '../domain/letters';
import { useAppStore } from '../state/app-store';
import { COLORS, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';
import { SettingsPage, SettingsGroup, SettingsRow } from './SettingsList';
import { Button } from './ui';

export function WithdrawalPreview() {
  const router = useRouter();
  const [step, setStep] = useState<'review' | 'confirm' | 'done'>('review');
  const state = useAppStore();
  const now = new Date();
  const tickets = availableConnectionTickets(state.tickets, state.letters, now, state.connections).length;
  const meetings = state.meetings.filter(m => Date.parse(m.date) > +now && state.connections.some(c => c.id === m.connectionId && !c.ended)).length;
  const home = () => router.dismissTo('/a01-splash');
  const close = () => router.canGoBack() ? router.back() : router.replace('/settings');
  return <SettingsPage title="회원 탈퇴" back={step === 'done' ? home : step === 'confirm' ? () => setStep('review') : close}>
    {step === 'done' ? <View style={styles.body}>
      <Ionicons name="checkmark-circle-outline" size={32} color={COLORS.sub} />
      <Text accessibilityRole="header" style={TYPE.title}>탈퇴 미리보기를 마쳤어요</Text>
      <Text style={styles.hint}>이 기기의 예시 프로필과 대화를 초기화했어요.</Text>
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
      <Text accessibilityRole="header" style={TYPE.title}>이 예시 계정을 초기화할까요?</Text>
      <Text style={styles.hint}>이 미리보기에서 작성한 내용을 지워요. 실제 계정이나 스토어 구독에는 영향이 없어요.</Text>
      <Button label="계정 유지하기" onPress={close} />
      <Pressable accessibilityRole="button" style={styles.dangerButton} onPress={() => {
        state.loadScenario('firstRun'); setStep('done');
      }}><Text style={styles.danger}>예시 계정 초기화</Text></Pressable>
    </View>}
  </SettingsPage>;
}
const styles = StyleSheet.create({
  body: { padding: SPACE.xl, gap: SPACE.m },
  hint: { ...TYPE.supporting, color: COLORS.sub },
  danger: { ...TYPE.action, color: COLORS.danger },
  dangerButton: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  summary: { ...TYPE.body, color: COLORS.ink, paddingVertical: SPACE.m },
});
