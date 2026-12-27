import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/AppText';
import { MeetingPlace } from '../../../components/MeetingPlace';
import { meetingDate, meetingTime } from '../../../components/ProposalCard';
import { BottomCTA, Button, confirm } from '../../../components/ds';
import { Empty, Header, Screen } from '../../../components/ui';
import { confirmedMeeting } from '../../../domain/actions';
import { cancelOn } from '../../../lib/rooms-sync';
import { useAppStore } from '../../../state/app-store';
import { GUTTER, RADIUS, SPACE, TYPE } from '../../../theme/tokens';
import { useTheme } from '../../../theme/use-theme';

export default function AppointmentDetails() {
  const { id, proposalId } = useLocalSearchParams<{ id: string; proposalId: string }>();
  const router = useRouter();
  const t = useTheme();
  const connection = useAppStore(s => s.connections.find(c => c.id === id));
  const meetings = useAppStore(s => s.meetings);
  const cancelMeeting = useAppStore(s => s.cancelMeeting);
  const serverRooms = useAppStore(s => s.serverRooms);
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
  return <Screen>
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
      {pending && <View style={[styles.card, { backgroundColor: t.markWeak }]}>
        <Text style={[TYPE.action, { color: t.ink }]}>변경 제안 중</Text>
        <Text style={[TYPE.body, { color: t.ink }]}>{meetingDate.format(new Date(pending.when))} · {meetingTime.format(new Date(pending.when))} · {pending.place}</Text>
        <Text style={[TYPE.supporting, { color: t.sub }]}>두 분이 동의하면 이 일정으로 바뀌어요.</Text>
      </View>}
    </ScrollView>
    <BottomCTA above={failed && <Text style={[TYPE.supporting, styles.center, { color: t.danger }]} accessibilityLiveRegion="polite">취소하지 못했어요. 다시 눌러 주세요.</Text>}>
      <Button kind="dangerWeak" label="약속 취소" onPress={async () => {
        if (await confirm({ title: '이 약속을 취소할까요?', message: '두 사람의 대화방에 취소한 내용이 남아요.', confirmLabel: '네, 약속 취소', cancelLabel: '약속 유지', danger: true })) confirmCancellation();
      }} />
      <Button label="변경 제안" onPress={() => router.push({ pathname: '/chat/meeting/[id]', params: { id, replyTo: proposalId } })} />
    </BottomCTA>
  </Screen>;
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: GUTTER.screen, paddingVertical: SPACE.xl, gap: SPACE.m },
  status: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  card: { borderRadius: RADIUS.l, padding: SPACE.lx, gap: SPACE.l },
  row: { flexDirection: 'row', gap: SPACE.m, alignItems: 'baseline' },
  center: { textAlign: 'center' },
});
