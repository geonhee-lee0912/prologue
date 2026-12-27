/** 연결된 상대와 지난 대화를 확인하는 목록. */
import { PERSON_CHAT_COPY } from '@prologue/shared';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { PersonChatRow } from '../../components/PersonChatRow';
import { confirm, ListRow, Result, TextButton } from '../../components/ds';
import { Empty, Header, Screen, SectionLabel } from '../../components/ui';
import { buildChatList } from '../../domain/chat-list';
import { roomActionFailureText } from '../../domain/room-action';
import { leaveRoomOn, refreshServerRooms } from '../../lib/rooms-sync';
import { useAppStore } from '../../state/app-store';
import { GUTTER, SPACE, TYPE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

export default function ChatsTab() {
  const t = useTheme();
  const router = useRouter();
  const state = useAppStore();
  const list = buildChatList(state);
  const pastOnly = useLocalSearchParams<{ section?: string }>().section === 'past';
  const [failure, setFailure] = useState<string | null>(null);
  useFocusEffect(useCallback(() => { void refreshServerRooms(); }, []));

  /** 나가기 — 끝난 대화를 내 목록에서만 지운다. 다시 열 수 없어 한 번 묻는다 */
  const leave = (id: string) => {
    const run = async () => {
      setFailure(null);
      const result = await leaveRoomOn(id);
      if (result !== 'ok') setFailure(roomActionFailureText('leave', result));
    };
    void confirm({ title: PERSON_CHAT_COPY.leaveConfirm, confirmLabel: '나가기', danger: true }).then(ok => { if (ok) void run(); });
  };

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
          <Result icon="chatbubbles-outline" title="아직 지난 대화가 없어요" description="연결이 끝난 대화는 여기에 남아서 다시 읽을 수 있어요." />
        )}

        {list.past.length > 0 ? (
          <>
            {!pastOnly && <SectionLabel>지난 대화</SectionLabel>}
            {failure && <Text style={[TYPE.supporting, styles.failure, { color: t.danger }]} accessibilityLiveRegion="polite">{failure}</Text>}
            {list.past.map((row) => (
              <View key={row.id} style={styles.pastRow}>
                <View style={styles.flex}><ListRow title={`${row.name} 님`} titleStyle="label" description="연결이 끝났어요" onPress={() => router.push(`/chat/${row.id}`)} /></View>
                <View style={styles.leave}><TextButton label="나가기" accessibilityLabel={`${row.name} 님과의 지난 대화에서 나가기`} onPress={() => leave(row.id)} /></View>
              </View>
            ))}
          </>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: SPACE.xl },
  failure: { paddingHorizontal: GUTTER.screen },
  pastRow: { flexDirection: 'row', alignItems: 'center' },
  flex: { flex: 1 },
  leave: { paddingRight: GUTTER.screen - SPACE.s },
});
