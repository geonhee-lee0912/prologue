import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { Header, Screen } from '../../components/ui';
import { availableConnectionTickets } from '../../domain/letters';
import { useAppStore } from '../../state/app-store';
import { RADIUS, SPACE, TYPE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

const products = [
  { path: '/shop/membership', icon: 'chatbubbles-outline', category: '1개월 · 3개월 구독', title: '멤버십', summary: '갈피와의 자유 대화, 연결은 연결권 없이' },
  { path: '/shop/connection-ticket', icon: 'ticket-outline', category: '한 장씩', title: '연결권 1장', summary: '소개받은 분과 대화하고 싶을 때 한 장씩' },
] as const;

export default function Shop() {
  const router = useRouter();
  const t = useTheme();
  const tickets = useAppStore(s => s.tickets);
  const letters = useAppStore(s => s.letters);
  const rooms = useAppStore(s => s.connections);
  const member = useAppStore(s => s.galpiChatAccess === 'member');
  const count = availableConnectionTickets(tickets, letters, new Date(), rooms).length;
  return (
    <Screen edges={['top', 'bottom']}>
      <Header title="상점" onBack={() => router.canGoBack() ? router.back() : router.replace('/friends')} />
      <ScrollView contentContainerStyle={styles.list}>
        <Pressable accessibilityRole="button" accessibilityLabel={`내 연결권, 사용 가능 ${count}장`}
          style={[styles.balance, { backgroundColor: t.fill }]} onPress={() => router.push('/shop/wallet')}>
          <View style={styles.copy}>
            <Text style={[TYPE.action, { color: t.sub }]}>내 연결권</Text>
            <Text style={[TYPE.title, { color: t.ink }]}>사용 가능 {count}장</Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={t.sub} />
        </Pressable>
        <Text accessibilityRole="header" style={[TYPE.heading, { color: t.ink }]}>상품</Text>
        {products.map(p => (
          <Pressable key={p.path} accessibilityRole="button" accessibilityLabel={`${p.title}, ${p.category}, 상세 보기`}
            onPress={() => router.push(p.path)} style={({ pressed }) => [styles.card, { borderColor: t.line, backgroundColor: pressed ? t.fill : t.bg }]}>
            <View style={[styles.icon, { backgroundColor: t.fill }]}><Ionicons name={p.icon} color={t.mark} size={25} /></View>
            <View style={styles.copy}>
              <Text style={[TYPE.caption, { color: t.sub }]}>{p.path === '/shop/membership' && member ? '이용 중' : p.category}</Text>
              <Text style={[TYPE.heading, { color: t.ink }]}>{p.title}</Text>
              <Text style={[TYPE.supporting, { color: t.sub }]}>{p.summary}</Text>
            </View>
            <Ionicons name="chevron-forward" size={16} color={t.sub} />
          </Pressable>
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingHorizontal: SPACE.l, paddingVertical: SPACE.xl, gap: SPACE.m },
  balance: { flexDirection: 'row', alignItems: 'center', padding: SPACE.xl, borderRadius: RADIUS.card, marginBottom: SPACE.m },
  card: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, borderWidth: 1, borderRadius: RADIUS.card, padding: SPACE.l },
  icon: { width: 48, height: 48, borderRadius: RADIUS.chip, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: SPACE.xs },
});
