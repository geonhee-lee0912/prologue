import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useReducer } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { Button, Header, Screen } from '../../components/ui';
import { ticketIsAvailable, ticketNames, ticketStatus, type TicketStatus } from '../../domain/ticket-wallet';
import { useAppStore } from '../../state/app-store';
import { RADIUS, SPACE, TYPE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

const statusLabel: Record<TicketStatus, string> = {
  available: '사용 가능', restored: '돌려받음 · 사용 가능', held: '예약 중',
  used: '사용 완료', review: '처리 확인 중',
};

export default function TicketWallet() {
  const router = useRouter();
  const t = useTheme();
  const tickets = useAppStore(s => s.tickets);
  const letters = useAppStore(s => s.letters);
  const rooms = useAppStore(s => s.connections);
  const [, tick] = useReducer(n => n + 1, 0);
  useEffect(() => {
    const timer = setInterval(tick, 30_000);
    return () => clearInterval(timer);
  }, []);
  const now = new Date();
  const entries = tickets.map(ticket => ({ ticket, status: ticketStatus(ticket, letters, rooms, now) }));
  const available = entries.filter(entry => ticketIsAvailable(entry.status));
  const sections = [
    { name: '보유 연결권', entries: available },
    { name: '예약·사용 내역', entries: entries.filter(entry => !ticketIsAvailable(entry.status)) },
  ];
  return <Screen edges={['top', 'bottom']}>
    <Header title="내 연결권" onBack={() => router.canGoBack() ? router.back() : router.replace('/shop')} />
    <ScrollView contentContainerStyle={styles.content}>
      <View style={[styles.balance, { backgroundColor: t.fill }]}>
        <Text style={[TYPE.action, { color: t.sub }]}>지금 쓸 수 있어요</Text>
        <Text style={[TYPE.hero, { color: t.ink }]}>{available.length}장</Text>
      </View>
      {sections.filter(section => section.entries.length).map(section => (
        <View key={section.name}>
          <Text accessibilityRole="header" style={[TYPE.heading, { color: t.ink }]}>{section.name}</Text>
          {groupTickets(section.entries).map(({ticket, status, count}) => (
            <View key={ticket.id} style={[styles.item, { borderBottomColor: t.line }]}>
              <Ionicons accessible={false} name="ticket-outline" size={21} color={ticketIsAvailable(status) ? t.mark : t.sub} />
              <View style={styles.details}>
                <Text style={[TYPE.label, { color: t.ink }]}>{ticketNames[ticket.kind]}</Text>
                {status !== 'available' && <Text style={[TYPE.caption, { color: t.sub }]}>{statusLabel[status]}</Text>}
              </View>
              <Text style={[TYPE.label, { color: t.ink }]}>{count}장</Text>
            </View>
          ))}
        </View>
      ))}
      {!entries.length && <Text style={[TYPE.body, { color: t.sub }]}>아직 연결권이 없어요. 산 연결권과 체험으로 받은 연결권이 여기에 모여요. 멤버십 중에는 연결권 없이 연결돼요.</Text>}
      <View style={styles.action}><Button variant="secondary" label="연결권 알아보기" onPress={() => router.push('/shop/connection-ticket')} /></View>
    </ScrollView>
  </Screen>;
}

function groupTickets<T extends { ticket: { id: string; kind: string }; status: TicketStatus }>(entries: T[]) {
  const groups = new Map<string, T & { count: number }>();
  for (const entry of entries) {
    const key = [entry.ticket.kind, entry.status].join('/');
    const group = groups.get(key);
    if (group) group.count += 1;
    else groups.set(key, { ...entry, count: 1 });
  }
  return [...groups.values()];
}

const styles = StyleSheet.create({
  content: { padding: SPACE.l, gap: SPACE.xl, paddingBottom: 32 },
  balance: { padding: SPACE.xl, gap: SPACE.xs, borderRadius: RADIUS.card },
  item: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, paddingVertical: SPACE.m, borderBottomWidth: StyleSheet.hairlineWidth },
  details: { flex: 1, gap: SPACE.xs },
  action: { flexDirection: 'row' },
});
