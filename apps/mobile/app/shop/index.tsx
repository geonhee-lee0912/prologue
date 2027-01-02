import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { Box, ListHeader, ListRow } from '../../components/ds';
import { Header, Screen } from '../../components/ui';
import { availableConnectionTickets } from '../../domain/letters';
import { useAppStore } from '../../state/app-store';
import { GUTTER, SPACE, TYPE, RADIUS } from '../../theme/tokens';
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
        <Box style={styles.balance} onPress={() => router.push('/shop/wallet')} accessibilityLabel={`내 연결권, 사용 가능 ${count}장`}>
          <View style={styles.copy}>
            <Text style={[TYPE.action, { color: t.sub }]}>내 연결권</Text>
            <Text style={[TYPE.title, { color: t.ink }]}>사용 가능 {count}장</Text>
          </View>
          <Ionicons name="chevron-forward" size={20} color={t.placeholder} />
        </Box>
        <ListHeader title="상품" />
        {products.map(p => (
          <ListRow key={p.path} onPress={() => router.push(p.path)} arrow accessibilityLabel={`${p.title}, ${p.category}, 상세 보기`}
            left={<View style={[styles.icon, { backgroundColor: t.markWeak }]}><Ionicons name={p.icon} color={t.mark} size={22} /></View>}
            title={<View style={styles.copy}>
              <Text style={[TYPE.caption, { color: t.sub }]}>{p.path === '/shop/membership' && member ? '이용 중' : p.category}</Text>
              <Text style={[TYPE.label, { color: t.ink }]}>{p.title}</Text>
            </View>}
            description={p.summary} />
        ))}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  list: { paddingTop: SPACE.s, paddingBottom: SPACE.xl },
  balance: { flexDirection: 'row', alignItems: 'center', padding: SPACE.lx, marginHorizontal: GUTTER.screen, marginBottom: SPACE.s },
  icon: { width: 40, height: 40, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  copy: { flex: 1, gap: 2 },
});
