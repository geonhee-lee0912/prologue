import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/AppText';
import { MeetingPlace } from '../../../components/MeetingPlace';
import { meetingDate, meetingTime } from '../../../components/ProposalCard';
import { Button, Empty, Header, Screen } from '../../../components/ui';
import { confirmedMeeting } from '../../../domain/actions';
import { cancelOn } from '../../../lib/rooms-sync';
import { useAppStore } from '../../../state/app-store';
import { TYPE } from '../../../theme/tokens';
import { useTheme } from '../../../theme/use-theme';

export default function AppointmentDetails() {
  const { id, proposalId } = useLocalSearchParams<{ id: string; proposalId: string }>();
  const router = useRouter();
  const t = useTheme();
  const connection = useAppStore(s => s.connections.find(c => c.id === id));
  const meetings = useAppStore(s => s.meetings);
  const cancelMeeting = useAppStore(s => s.cancelMeeting);
  const serverRooms = useAppStore(s => s.serverRooms);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const [failed, setFailed] = useState(false);
  const meeting = confirmedMeeting(meetings, connection, proposalId, new Date());
  const back = () => router.canGoBack() ? router.back() : router.replace({ pathname: '/chat/[id]', params: { id } });
  if (!connection || !meeting) return <Screen><Header title="약속 상세" onBack={back} /><Empty text="현재 확정된 약속이 없어요." /></Screen>;
  const pending = connection.messages.find(m => m.meetingProposal?.revisionOf === proposalId && !m.meetingProposal.status)?.meetingProposal;
  const date = new Date(meeting.date);
  const confirmCancellation = () => {
    if (serverRooms) {
      // 서버 대화방 — 서버가 취소하고 안내 줄을 남긴다 (약속과 만남 설계 7장)
      void cancelOn(id, proposalId).then(result => (result === 'ok' ? back() : setFailed(true)));
      return;
    }
    cancelMeeting(id, proposalId);
    if (__DEV__ && Platform.OS === 'web' && window.name === 'prologue-device-frame' && id === 'preview-connection-1') {
      const { showMeetingToRecipient } = require('../../../mock/scenarios') as typeof import('../../../mock/scenarios');
      useAppStore.setState(showMeetingToRecipient(useAppStore.getState(), new Date()));
      router.replace({ pathname: '/chat/[id]', params: { id } });
      return;
    }
    back();
  };
  return <Screen edges={['top', 'bottom']}>
    <Header title="약속 상세" onBack={back} />
    <ScrollView contentContainerStyle={styles.body}>
      <View style={styles.status}><Ionicons name="checkmark-circle-outline" color={t.mark} size={18} />
        <Text style={[TYPE.action, { color: t.mark }]}>확정된 약속</Text></View>
      <Text style={[TYPE.title, { color: t.ink }]}>{connection.name} 님과의 약속</Text>
      <View style={[styles.card, { backgroundColor: t.fill }]}>
        {[
          ['날짜', date.getFullYear() + '년 ' + meetingDate.format(date)],
          ['시간', meetingTime.format(date)],
          ...(meeting.address ? [] : [['장소', meeting.place]]),
        ].map(([label, value]) => <View key={label} style={styles.row}>
          <Text style={[TYPE.supporting, { color: t.sub, width: 40 }]}>{label}</Text>
          <Text selectable style={[TYPE.label, { color: t.ink, flex: 1 }]}>{value}</Text>
        </View>)}
      </View>
      {meeting.place && meeting.address && <MeetingPlace place={meeting.place} address={meeting.address} />}
      {pending && <View style={[styles.card, { borderColor: t.line, borderWidth: 1 }]}>
        <Text style={[TYPE.action, { color: t.ink }]}>변경 제안 중</Text>
        <Text style={[TYPE.body, { color: t.ink }]}>{meetingDate.format(new Date(pending.when))} · {meetingTime.format(new Date(pending.when))} · {pending.place}</Text>
        <Text style={[TYPE.supporting, { color: t.sub }]}>두 분이 동의하면 이 일정으로 바뀌어요.</Text>
      </View>}
    </ScrollView>
    <View style={styles.footer}>
      {confirmCancel ? <>
        <Text accessibilityRole="header" style={[TYPE.heading, { color: t.ink }]}>이 약속을 취소할까요?</Text>
        <Text style={[TYPE.supporting, { color: t.sub }]}>두 사람의 대화방에 취소한 내용이 남아요.</Text>
        {failed && <Text style={[TYPE.caption, { color: t.danger }]} accessibilityLiveRegion="polite">취소하지 못했어요. 다시 눌러 주세요.</Text>}
        <Pressable accessibilityRole="button" onPress={confirmCancellation}
          style={[styles.destructive, { backgroundColor: t.danger }]}><Text style={[TYPE.primaryButton, { color: t.onInk }]}>네, 약속 취소</Text></Pressable>
        <Button label="약속 유지" variant="secondary" onPress={() => setConfirmCancel(false)} />
      </> : <>
        <Button label="변경 제안" onPress={() => router.push({ pathname: '/chat/meeting/[id]', params: { id, replyTo: proposalId } })} />
        <Pressable accessibilityRole="button" onPress={() => setConfirmCancel(true)} style={styles.destructive}>
          <Text style={[TYPE.action, { color: t.danger }]}>약속 취소</Text>
        </Pressable>
      </>}
    </View>
  </Screen>;
}

const styles = StyleSheet.create({
  body: { padding: 24, gap: 14 },
  status: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  card: { borderRadius: 16, padding: 18, gap: 16 },
  row: { flexDirection: 'row', gap: 12, alignItems: 'baseline' },
  footer: { paddingHorizontal: 20, paddingVertical: 12, gap: 8 },
  destructive: { minHeight: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 12 },
});
