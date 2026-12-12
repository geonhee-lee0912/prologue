/** 연결된 상대와 지난 대화를 확인하는 목록. */
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { PersonChatRow } from '../../components/PersonChatRow';
import { Empty, Header, Screen, SectionLabel } from '../../components/ui';
import { buildChatList } from '../../domain/chat-list';
import { useAppStore } from '../../state/app-store';
import { TYPE, SPACE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

export default function ChatsTab() {
  const t = useTheme();
  const router = useRouter();
  const state = useAppStore();
  const list = buildChatList(state);
  const pastOnly = useLocalSearchParams<{ section?: string }>().section === 'past';

  return (
    <Screen edges={['top', 'bottom']}>
      <Header title={pastOnly ? '지난 대화' : '대화'} onBack={() => router.canGoBack() ? router.back() : router.replace('/friends')} />
      <ScrollView contentContainerStyle={styles.scroll}>
        {!pastOnly && list.active.length === 0 && list.past.length === 0 ? (
          <Empty text="아직 연결된 분이 없어요. 갈피가 편지를 쓰면 여기에 대화가 생겨요." />
        ) : null}

        {!pastOnly && list.active.map(row => <PersonChatRow key={row.id} row={row} />)}
        {/* 빈 화면은 내 이야기와 같은 짜임 (운영자 화면 검토 2026-12-06) */}
        {pastOnly && list.past.length === 0 && (
          <View style={styles.welcome}>
            <View style={[styles.icon, { backgroundColor: t.fill }]}><Ionicons name="chatbubbles-outline" size={24} color={t.sub} /></View>
            <Text style={[TYPE.label, { color: t.ink }]}>아직 지난 대화가 없어요</Text>
            <Text style={[TYPE.supporting, { color: t.sub }]}>연결이 끝난 대화는 여기에 남아서 다시 읽을 수 있어요.</Text>
          </View>
        )}

        {list.past.length > 0 ? (
          <>
            {!pastOnly && <SectionLabel>지난 대화</SectionLabel>}
            {list.past.map((row) => (
              <Pressable key={row.id} accessibilityRole="button" onPress={() => router.push(`/chat/${row.id}`)} style={styles.row}>
                <Text style={[TYPE.label, { color: t.ink }]}>{row.name} 님</Text>
                <Text style={[TYPE.supporting, { color: t.sub }]}>연결이 끝났어요</Text>
              </Pressable>
            ))}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: SPACE.xl },
  welcome: { marginHorizontal: SPACE.l, marginVertical: 40, gap: SPACE.s },
  icon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: SPACE.s },
  row: { gap: SPACE.xs, paddingHorizontal: SPACE.l, paddingVertical: SPACE.m },
});
