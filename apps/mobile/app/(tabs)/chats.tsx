/** 연결된 상대와 지난 대화를 확인하는 목록. */
import { useRouter } from 'expo-router';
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

  return (
    <Screen edges={['top', 'bottom']}>
      <Header title="대화" onBack={() => router.canGoBack() ? router.back() : router.replace('/friends')} />
      <ScrollView contentContainerStyle={styles.scroll}>
        {list.active.length === 0 ? (
          <Empty text="아직 연결된 분이 없어요. 갈피가 편지를 쓰면 여기에 대화가 생겨요." />
        ) : null}

        {list.active.map(row => <PersonChatRow key={row.id} row={row} />)}

        {list.past.length > 0 ? (
          <>
            <SectionLabel>지난 대화</SectionLabel>
            {list.past.map((row) => (
              <Pressable key={row.id} accessibilityRole="button" onPress={() => router.push(`/chat/${row.id}`)} style={styles.row}>
                <Text style={[styles.pastName, { color: t.sub }]}>{row.name} 님</Text>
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
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, paddingHorizontal: SPACE.l, paddingVertical: SPACE.s },
  pastName: TYPE.supporting,
});
