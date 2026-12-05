import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { Ionicons } from '@expo/vector-icons';
import { Button, Header, Screen, SectionLabel } from '../../components/ui';
import { localDateKey } from '../../domain/time';
import { useAppStore } from '../../state/app-store';
import { SPACE, TYPE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

export default function StoryTab() {
  const router = useRouter();
  const t = useTheme();
  const state = useAppStore();
  const [confirming, setConfirming] = useState<string | null>(null);
  const records = [
    ...state.tasteCards.flatMap(card => card.picked === null ? [] : [{
      key: 'taste-' + card.id, title: card.options[card.picked], source: '취향 카드', date: card.date,
      remove: () => state.removeTasteRecord(card.id),
    }]),
    ...state.chapters.map(chapter => ({
      key: 'chapter-' + chapter.id, title: chapter.title, source: '갈피와의 대화', date: localDateKey(new Date(chapter.addedAt)),
      remove: () => state.removeChapter(chapter.id),
    })),
  ].sort((a, b) => b.date.localeCompare(a.date));

  return (
    <Screen edges={['top', 'bottom']}>
      <Header title="내 이야기" onBack={() => router.canGoBack() ? router.back() : router.replace('/friends')} />
      <ScrollView contentContainerStyle={styles.scroll}>
        {records.length === 0 && (
          <View style={styles.welcome}>
            <View style={[styles.book, { backgroundColor: t.fill }]}><Ionicons name="book-outline" size={24} color={t.sub} /></View>
            <Text style={[TYPE.label, { color: t.ink }]}>아직 담긴 이야기가 없어요</Text>
            <Text style={[TYPE.supporting, { color: t.sub }]}>소식에서 고른 취향과 갈피에게 들려준 이야기가 여기에 모여요.</Text>
            <View style={styles.emptyAction}><Button compact variant="secondary" label="갈피와 이야기하기" onPress={() => router.push('/galpi/chat')} /></View>
          </View>
        )}
        {records.length > 0 && <>
          <SectionLabel>내 이야기 기록</SectionLabel>
          {records.map(record => (
            <View key={record.key} style={[styles.row, { borderBottomColor: t.line }]}>
              <View style={styles.entry}>
                <Text style={[TYPE.caption, { color: t.sub }]}>{record.source} · {record.date}</Text>
                <Text style={[TYPE.body, { color: t.ink }]}>{record.title}</Text>
              </View>
              {confirming === record.key ? <>
                <Pressable accessibilityRole="button" onPress={() => setConfirming(null)} style={styles.control}>
                  <Text style={[TYPE.supporting, { color: t.sub }]}>취소</Text>
                </Pressable>
                <Pressable accessibilityRole="button" onPress={() => { record.remove(); setConfirming(null); }} style={styles.control}>
                  <Text style={[TYPE.action, { color: t.danger }]}>빼기 확인</Text>
                </Pressable>
              </> : (
                <Pressable accessibilityRole="button" accessibilityLabel={record.title + ' 기록에서 빼기'}
                  onPress={() => setConfirming(record.key)} style={styles.control}>
                  <Text style={[TYPE.supporting, { color: t.sub }]}>빼기</Text>
                </Pressable>
              )}
            </View>
          ))}
        </>}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: SPACE.xl },
  welcome: { marginHorizontal: SPACE.l, marginVertical: 40, gap: SPACE.s },
  book: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: SPACE.s },
  emptyAction: { marginTop: SPACE.m, alignSelf: 'flex-start', minWidth: 164 },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, marginHorizontal: SPACE.l,
    paddingVertical: SPACE.s, borderBottomWidth: StyleSheet.hairlineWidth },
  entry: { flex: 1, gap: SPACE.xs },
  control: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
});
