import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/AppText';
import { Button, TextButton, TextField } from '../../../components/ds';
import { Empty, Header, Screen } from '../../../components/ui';
import { canEditOwnLetter, MAX_LETTER_STORY, sharedOwnParagraphs, type OwnStoryChange } from '../../../domain/own-letter-stories';
import { letterActionFailureText } from '../../../domain/letter-action';
import type { OwnLetterStory } from '../../../domain/types';
import { useAppStore } from '../../../state/app-store';
import { useLetterDeadline } from '../../../state/use-letter-deadline';
import { changeOwnStoryOn, type LetterSyncResult } from '../../../lib/letters-sync';
import { COLORS, GUTTER, RADIUS, SPACE, TYPE } from '../../../theme/tokens';

function Action({ label, onPress, primary = false, disabled = false }: { label: string; onPress: () => void; primary?: boolean; disabled?: boolean }) {
  return <Button size={38} display="inline" kind={primary ? 'primary' : 'secondary'} label={label} disabled={disabled} onPress={onPress} />;
}

/** 서버의 답을 기다렸다가 성공했을 때만 입력창을 닫는다 — 실패하면 쓴 글을 두고 안내한다 (PR #25 Codex 리뷰) */
function StoryRow({ story, change, cancelNew, saved }: { story?: OwnLetterStory; change: (edit: OwnStoryChange) => Promise<LetterSyncResult>;
  cancelNew?: () => void; saved?: () => void }) {
  const [editing, setEditing] = useState(!story);
  const [draft, setDraft] = useState(story?.text ?? '');
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string>();
  function edit() { setDraft(story?.text ?? ''); setFailure(undefined); setEditing(true); }
  async function send(next: OwnStoryChange, done?: () => void) {
    if (sending) return;
    setSending(true);
    setFailure(undefined);
    const result = await change(next);
    setSending(false);
    if (result === 'ok') done?.();
    else setFailure(letterActionFailureText('story', result));
  }
  const failureLine = failure && <Text style={[styles.hint, { color: COLORS.danger }]} accessibilityLiveRegion="polite">{failure}</Text>;
  return <View style={styles.story}>
    {editing ? <>
      <TextField accessibilityLabel="이번 편지에 담을 내 이야기" multiline value={draft} onChangeText={setDraft}
        placeholder="상대에게 전하고 싶은 이야기를 적어 주세요" maxLength={MAX_LETTER_STORY} style={styles.input} />
      <View style={styles.actions}>
        <Action label="취소" onPress={() => { setFailure(undefined); if (cancelNew) cancelNew(); else setEditing(false); }} />
        <Action primary label="확인하고 담기" disabled={!draft.trim() || sending}
          onPress={() => void send({ kind: 'approve', text: draft }, saved ?? (() => setEditing(false)))} />
      </View>
      {failureLine}
    </> : story && <>
      <Text style={styles.status}>{story.state === 'approved' ? '내가 확인한 문장' : story.state === 'omitted' ? '이번 편지에서 뺀 문장' : '갈피가 제안한 문장'}</Text>
      <Text style={[styles.sentence, story.state === 'omitted' && styles.muted]}>{story.text}</Text>
      <View style={styles.actions}>
        {story.state === 'suggested' && <Action primary label="이대로 담기" disabled={sending} onPress={() => void send({ kind: 'approve', text: story.text })} />}
        {story.state === 'omitted' ? <Action label="다시 확인하기" onPress={edit} /> : <>
          <Action label="문장 수정" onPress={edit} />
          <Action label="이번 편지에서 빼기" disabled={sending} onPress={() => void send({ kind: 'omit' })} />
        </>}
        {story.previous && <Action label={story.state === 'omitted' && story.previous.state === 'approved' ? '빼기 취소하고 다시 담기' : '방금 변경 취소'} disabled={sending} onPress={() => void send({ kind: 'undo' })} />}
      </View>
      {failureLine}
    </>}
  </View>;
}

export default function OwnLetterStories() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const state = useAppStore();
  const [adding, setAdding] = useState(false);
  const [preview, setPreview] = useState(false);
  const letter = state.letters.find(item => item.id === id);
  const now = useLetterDeadline(letter?.expiresAt);
  const close = () => router.canGoBack() ? router.back() : router.replace('/me/letter-preview');
  if (!letter || !canEditOwnLetter(state, letter, now)) return <Screen edges={['top', 'bottom']}>
    <Header title="이번 편지의 내 이야기" onBack={close} /><Empty text="이 소개는 닫혔어요." />
  </Screen>;
  const name = letter.profiles[letter.chosenCandidateId!]?.name;
  const stories = state.ownLetterStories?.[letter.id] ?? [];
  const published = sharedOwnParagraphs(state, letter.id, now);
  const shared = ['profileOpen', 'acceptedWaiting', 'connected'].includes(letter.status);
  return <Screen edges={['top', 'bottom']}>
    <Header title="이번 편지의 내 이야기" onBack={close} />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
      <Text style={styles.title}>{name ? name + ' 님에게 전할 이야기' : '이번 소개에 전할 이야기'}</Text>
      <Text style={styles.hint}>내가 확인한 문장만 서로 프로필을 공개한 뒤 상대에게 보여요. 이야기를 담지 않아도 소개는 이어져요.</Text>
      {stories.map(story => <StoryRow key={story.id} story={story} change={edit => changeOwnStoryOn(letter.id, story.id, edit)} />)}
      {adding ? <StoryRow cancelNew={() => setAdding(false)} change={edit => changeOwnStoryOn(letter.id, null, edit)} saved={() => setAdding(false)} /> :
        <View style={styles.add}><TextButton tone="ink" label="＋ 내 문장 추가" onPress={() => setAdding(true)} /></View>}
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: preview }} style={styles.preview}
        onPress={() => setPreview(value => !value)}>
        <Ionicons name="eye-outline" color={COLORS.sub} size={18} />
        <Text style={[styles.link, { flex: 1 }]}>지금 상대에게 보이는 이야기</Text>
        <Ionicons name={preview ? 'chevron-up' : 'chevron-down'} color={COLORS.sub} size={16} />
      </Pressable>
      {preview && (published.length ? published.map((paragraph, i) => <Text key={i} style={styles.published}>{paragraph}</Text>)
        : <Text style={styles.hint}>{shared ? '공개한 이야기 없이 기본 프로필만 보여요.' : '서로 프로필 공개에 동의하면 확인한 문장이 보여요.'}</Text>)}
    </ScrollView>
  </Screen>;
}
const styles = StyleSheet.create({
  page: { paddingHorizontal: GUTTER.screen, paddingTop: SPACE.l, gap: SPACE.m, paddingBottom: SPACE.xl },
  title: { ...TYPE.heading, color: COLORS.ink, marginTop: SPACE.m }, hint: { ...TYPE.supporting, color: COLORS.sub },
  story: { gap: SPACE.s, paddingVertical: SPACE.l, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.line },
  status: { ...TYPE.caption, color: COLORS.sub }, sentence: { ...TYPE.body, color: COLORS.ink }, muted: { color: COLORS.sub },
  input: { minHeight: 100 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.s },
  add: { alignItems: 'flex-start', minHeight: 44, justifyContent: 'center' },
  link: { ...TYPE.action, color: COLORS.ink }, preview: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: SPACE.s, marginTop: SPACE.m },
  published: { ...TYPE.body, color: COLORS.ink, backgroundColor: COLORS.fill, padding: SPACE.l, borderRadius: RADIUS.m },
});
