import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { IntroductionCriteriaFields } from '../../components/IntroductionCriteriaFields';
import { Button, Header, Screen } from '../../components/ui';
import { criteriaFrom, savedCriteria } from '../../domain/introduction-criteria';
import { validAgeRange } from '../../domain/signup-profile';
import { areaCardToConfirm, confirmAreasOnServer } from '../../lib/meeting-area-server';
import { syncCriteria } from '../../lib/profile-server-live';
import { setLetterPauseOn } from '../../lib/letters-sync';
import { useAppStore } from '../../state/app-store';
import { COLORS, RADIUS, SPACE, TYPE } from '../../theme/tokens';

export default function IntroductionSettingsScreen() {
  const router = useRouter();
  const pause = useAppStore(s => s.settings.pauseLetters);
  const save = useAppStore(s => s.saveIntroductionCriteria);
  const [draft, setDraft] = useState(() => savedCriteria(useAppStore.getState()));
  const back = () => router.canGoBack() ? router.back() : router.replace('/settings');
  function submit() {
    const state = useAppStore.getState();
    // 갈피가 묻던 만날 지역을 여기서 바꿨으면 그 카드도 확인한다 — 서버에 기준을 저장한 뒤 답한다 (소개 준비 연결 설계)
    const card = areaCardToConfirm(state.galpiMessages, savedCriteria(state).meetingAreas, criteriaFrom(draft).meetingAreas);
    back();
    if (!card) {
      save(draft);
      void syncCriteria(useAppStore.getState().introductionCriteria);
      return;
    }
    void confirmAreasOnServer(card, criteriaFrom(draft)).then(result => {
      if (result === 'ok') return;
      const [title, message] = ['저장하지 못했어요', '다시 시도해 주세요.'];
      if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
      else Alert.alert(title, message);
    });
  }

  return <Screen edges={['top', 'bottom']}>
    <Header title="소개 설정" onBack={back} />
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <View style={styles.status}>
          <View style={styles.statusTitle}>
            <Ionicons name={pause ? 'pause-circle-outline' : 'mail-open-outline'} size={20} color={COLORS.ink} />
            <Text accessibilityLiveRegion="polite" style={styles.label}>{pause ? '새 소개를 쉬고 있어요' : '새 소개를 받고 있어요'}</Text>
          </View>
          <Text style={styles.copy}>{pause
            ? '쉬는 동안에는 서로에게 새로 소개되지 않아요. 받은 편지와 이어진 대화는 그대로예요.'
            : '소개를 쉬어도 이미 받은 편지는 기한까지 읽고 답할 수 있어요.'}</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={pause ? '소개 다시 받기' : '소개 쉬기'}
            onPress={() => void setLetterPauseOn(!pause)} style={styles.statusAction}>
            <Text style={styles.action}>{pause ? '소개 다시 받기' : '소개 쉬기'}</Text>
            <Ionicons name="chevron-forward" size={14} color={COLORS.sub} />
          </Pressable>
        </View>
        <View style={styles.heading}>
          <Text style={styles.title}>내 소개 기준</Text>
          <Text style={styles.copy}>갈피가 다음 상대를 소개할 때 참고해요. 이 기준은 나만 볼 수 있어요.</Text>
        </View>
        <IntroductionCriteriaFields value={draft} update={changes => setDraft(previous => ({ ...previous, ...changes }))} />
      </ScrollView>
      <View style={styles.footer}><Button label="기준 저장하기" disabled={!validAgeRange(draft)} onPress={submit} /></View>
    </KeyboardAvoidingView>
  </Screen>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  content: { paddingHorizontal: SPACE.l, paddingTop: SPACE.l, paddingBottom: SPACE.xl },
  status: { backgroundColor: COLORS.fill, borderRadius: RADIUS.card, padding: SPACE.l, paddingBottom: SPACE.s },
  statusTitle: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, marginBottom: SPACE.xs },
  label: { ...TYPE.label, color: COLORS.ink },
  copy: { ...TYPE.supporting, color: COLORS.sub },
  statusAction: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, minHeight: 44, alignSelf: 'flex-start' },
  action: { ...TYPE.action, color: COLORS.ink },
  heading: { marginTop: 32, marginBottom: SPACE.xl, gap: SPACE.xs },
  title: { ...TYPE.heading, color: COLORS.ink },
  footer: { flexDirection: 'row', paddingHorizontal: SPACE.l, paddingVertical: SPACE.s, backgroundColor: COLORS.bg },
});
