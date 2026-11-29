import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/AppText';
import { meetingDate, meetingTime } from '../../../components/ProposalCard';
import { Button, Empty, Header, Screen } from '../../../components/ui';
import { upcomingMeetings } from '../../../domain/actions';
import { hasSafetyReport } from '../../../domain/connection-safety';
import { connectionTicketOutcome } from '../../../domain/ticket-wallet';
import { useAppStore } from '../../../state/app-store';
import { TYPE } from '../../../theme/tokens';
import { useTheme } from '../../../theme/use-theme';

export default function EndConnectionScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const t = useTheme();
  const connection = useAppStore(s => s.connections.find(c => c.id === id));
  const letter = useAppStore(s => s.letters.find(l => l.id === connection?.letterId));
  const hasReport = useAppStore(s => !!connection && hasSafetyReport(s.reportReceipts, connection));
  const meetings = useAppStore(s => s.meetings);
  const end = useAppStore(s => s.endConnection);
  const back = () => router.dismissTo({ pathname: '/chat/[id]', params: { id } });
  const now = new Date();
  const upcoming = upcomingMeetings(meetings, id, now);
  const outcome = connection && connectionTicketOutcome({ ...connection, ended: true, endedAt: now.toISOString(),
    endKind: hasReport ? 'review' : 'me' }, now);
  const ownHold = letter?.reservedTicketId && !letter.invitedWithSpecialTicket;

  return <Screen edges={['top', 'bottom']}>
    <Header title="연결 끝내기" onBack={back} />
    {!connection || connection.ended ? <Empty text="이미 연결이 끝난 대화예요." /> : <>
      <ScrollView contentContainerStyle={styles.body}>
        <Text accessibilityRole="header" style={[TYPE.title, { color: t.ink }]}>{connection.name} 님과의 연결을 끝낼까요?</Text>
        <Text style={[TYPE.body, { color: t.sub }]}>두 분의 친구 목록에서 서로 사라지고 소개 편지도 닫혀요. 나눈 메시지는 지난 대화에서 읽을 수 있어요.</Text>
        {ownHold && (outcome?.stage === 'endedEarly' || outcome?.stage === 'review') &&
          <View style={[styles.meetings, { backgroundColor: t.fill }]}>
            <Text style={[TYPE.action, { color: t.ink }]}>내 연결권</Text>
            <Text style={[TYPE.body, { color: t.sub }]}>{outcome.stage === 'review'
              ? '신고한 연결의 연결권은 별도로 확인해요.'
              : '지금 직접 끝내면 이 대화에 예약한 내 연결권 한 장을 사용해요.'}</Text>
          </View>}
        {upcoming.length > 0 && <View style={[styles.meetings, { backgroundColor: t.fill }]}>
          <Text style={[TYPE.action, { color: t.ink }]}>함께 취소되는 약속</Text>
          {upcoming.map((meeting, index) => <View key={meeting.proposalId ?? index}>
            <Text style={[TYPE.body, { color: t.ink }]}>{meetingDate.format(new Date(meeting.date))} · {meetingTime.format(new Date(meeting.date))}</Text>
            {!!meeting.place && <Text style={[TYPE.supporting, { color: t.sub }]}>{meeting.place}</Text>}
          </View>)}
        </View>}
      </ScrollView>
      <View style={styles.footer}>
        <Button variant="secondary" label="대화로 돌아가기" onPress={back} />
        <Pressable accessibilityRole="button" style={styles.end} onPress={() => { end(id); back(); }}>
          <Text style={[TYPE.primaryButton, { color: t.danger }]}>연결 끝내기</Text>
        </Pressable>
      </View>
    </>}
  </Screen>;
}

const styles = StyleSheet.create({
  body: { padding: 24, gap: 16 },
  meetings: { marginTop: 8, padding: 16, gap: 12, borderRadius: 16 },
  footer: { paddingHorizontal: 20, paddingVertical: 12, gap: 4 },
  end: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
