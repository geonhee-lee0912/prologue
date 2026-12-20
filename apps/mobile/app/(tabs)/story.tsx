import type { GalpiMemoryDto } from '@prologue/shared';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { Ionicons } from '@expo/vector-icons';
import { ForgetMemorySheet } from '../../components/ForgetMemorySheet';
import { Button, Header, Screen, SectionLabel } from '../../components/ui';
import { libraryTitle, shelfSections, storyMode } from '../../domain/story-shelf';
import { galpiUsesServer } from '../../lib/galpi-server';
import { forgetGalpiMemory, loadGalpiMemories } from '../../lib/galpi-memories';
import { localDateKey } from '../../domain/time';
import { useAppStore } from '../../state/app-store';
import { SPACE, TYPE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

export default function StoryTab() {
  const router = useRouter();
  const t = useTheme();
  const state = useAppStore();
  const [confirming, setConfirming] = useState<string | null>(null);
  const params = useLocalSearchParams<{ preview?: string }>();
  // 로그인했으면 서버의 "갈피가 기억하는 것"을 장별로 보인다. 미리보기는 _layout 이 넣은 예시 기억을 보인다 (설계 2026-12-20 내 서고 화면)
  const preview = __DEV__ && !!params.preview;
  // null = 로그인 확인 전. 확인 전에는 그리지 않아 옛 예시 화면이 잠깐 비치지 않게 한다
  const [server, setServer] = useState<boolean | null>(preview ? false : null);
  const [loadFailed, setLoadFailed] = useState(false);
  useEffect(() => {
    if (preview) return;
    let live = true;
    void galpiUsesServer().then(uses => { if (live) setServer(current => current ?? uses); });
    return () => { live = false; };
  }, [preview]);
  const load = useCallback(() => {
    if (preview) return;
    // 포커스마다 다시 정한다 — 로그아웃 뒤에도 탭이 남아 있으면 옛 예시 화면으로 돌아간다
    void loadGalpiMemories().then(result => { setServer(result !== 'mock'); setLoadFailed(result === 'failed'); });
  }, [preview]);
  useFocusEffect(load);
  const memories = state.galpiMemories;
  const [forgetting, setForgetting] = useState<GalpiMemoryDto | null>(null);
  const [forgetBusy, setForgetBusy] = useState(false);
  const [forgetFailed, setForgetFailed] = useState(false);
  const openedPreview = useRef(false);
  useEffect(() => {
    if (!__DEV__ || params.preview !== 'story-remove' || openedPreview.current || !memories?.length) return;
    openedPreview.current = true;
    setForgetting(memories[0]);
  }, [params.preview, memories]);
  const close = () => router.canGoBack() ? router.back() : router.replace('/friends');
  const forget = () => {
    if (!forgetting || forgetBusy) return;
    if (preview) { state.removeGalpiMemory(forgetting.id); setForgetting(null); return; }
    setForgetBusy(true);
    setForgetFailed(false);
    void forgetGalpiMemory(forgetting.id).then(result => {
      setForgetBusy(false);
      if (result === 'ok') setForgetting(null);
      else setForgetFailed(true);
    });
  };
  const keep = () => { if (!forgetBusy) { setForgetting(null); setForgetFailed(false); } };

  const mode = storyMode(server, memories);
  if (mode === 'checking') return <Screen edges={['top', 'bottom']}><View /></Screen>;
  if (mode === 'shelf') {
    const sections = shelfSections(memories ?? []);
    const empty = sections.every(section => !section.memories.length);
    return (
      <Screen edges={['top', 'bottom']}>
        <Header title={libraryTitle(state.userName)} onBack={close} />
        <ScrollView contentContainerStyle={styles.scroll}>
          {memories === null && loadFailed && (
            <View style={styles.welcome}>
              <Text style={[TYPE.label, { color: t.ink }]}>서고를 불러오지 못했어요</Text>
              <View style={styles.emptyAction}><Button compact variant="secondary" label="다시 시도" onPress={load} /></View>
            </View>
          )}
          {memories !== null && empty && (
            <View style={styles.welcome}>
              <View style={[styles.book, { backgroundColor: t.fill }]}><Ionicons name="book-outline" size={24} color={t.sub} /></View>
              <Text style={[TYPE.label, { color: t.ink }]}>아직 담긴 이야기가 없어요</Text>
              <Text style={[TYPE.supporting, { color: t.sub }]}>갈피에게 들려준 이야기를 갈피가 장마다 정리해 여기에 꽂아 둬요. 다른 사람에게는 보이지 않아요.</Text>
              <View style={styles.emptyAction}><Button compact variant="secondary" label="갈피와 이야기하기" onPress={() => router.push('/galpi/chat')} /></View>
            </View>
          )}
          {memories !== null && !empty && <>
            <Text style={[TYPE.notice, styles.intro, { color: t.sub }]}>갈피가 대화에서 기억해 둔 이야기예요. 다른 사람에게는 보이지 않아요.</Text>
            {sections.map(section => (
              <View key={section.page}>
                <SectionLabel>{section.title}</SectionLabel>
                {section.memories.length ? section.memories.map(memory => (
                  <View key={memory.id} style={[styles.row, { borderBottomColor: t.line }]}>
                    <Text style={[TYPE.body, styles.entry, { color: t.ink }]}>{memory.text}</Text>
                    <Pressable accessibilityRole="button" accessibilityLabel={memory.text + ' 기억 빼기'}
                      onPress={() => { setForgetFailed(false); setForgetting(memory); }} style={styles.control}>
                      <Text style={[TYPE.supporting, { color: t.sub }]}>빼기</Text>
                    </Pressable>
                  </View>
                )) : (
                  <Text style={[TYPE.supporting, styles.none, { color: t.sub, borderBottomColor: t.line }]}>아직 담긴 이야기가 없어요</Text>
                )}
              </View>
            ))}
          </>}
        </ScrollView>
        {forgetting && <ForgetMemorySheet memory={forgetting} busy={forgetBusy} failed={forgetFailed} onForget={forget} onKeep={keep} />}
      </Screen>
    );
  }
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
      <Header title="내 이야기" onBack={close} />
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
  intro: { marginHorizontal: SPACE.l, marginTop: SPACE.m },
  none: { marginHorizontal: SPACE.l, paddingVertical: SPACE.m, borderBottomWidth: StyleSheet.hairlineWidth },
});
