import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View } from 'react-native';
import { LETTER_TASTE_EXAMPLE, LETTER_TASTE_LIMIT } from '../domain/letter-taste';
import { useAppStore } from '../state/app-store';
import type { ChatColors } from '../theme/chat-colors';
import { SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text, TextInput } from './AppText';
import { chatSurfaces } from './ChatRoomLayout';
import { GalpiAvatar } from './GalpiAvatar';
import { Button } from './ui';

export function LetterTastePrompt({ reason, colors }: { reason: string; colors: ChatColors }) {
  const t = useTheme();
  const paragraphs = reason.trim().split(/\n\s*\n/);
  const whyYou = paragraphs.length === 3 ? paragraphs[1] : reason;
  return <View style={styles.prompt}>
    <GalpiAvatar size={32} />
    <View style={[styles.bubble, chatSurfaces.bubble, chatSurfaces.incomingStart, { backgroundColor: colors.incoming }]}>
      <Text style={[TYPE.caption, { color: t.sub }]}>이번 편지의 소개 이유</Text>
      <View style={[styles.quote, { borderColor: t.line }]}>
        <Text style={[TYPE.supporting, { color: colors.incomingText }]}>{whyYou}</Text>
      </View>
      <Text style={[TYPE.body, { color: colors.incomingText }]}>내가 다르게 이해한 게 있어요? 어떤 점이 더 좋은지 알려줘요.</Text>
    </View>
  </View>;
}

export function LetterTasteComposer({ letterId, available, onReturn }: {
  letterId: string; available: boolean; onReturn: () => void;
}) {
  const t = useTheme();
  const previous = useAppStore(s => s.privateLetterTaste?.corrections.find(c => c.letterId === letterId)?.text);
  const save = useAppStore(s => s.saveLetterTaste);
  const [draft, setDraft] = useState(previous ?? '');
  const [unavailable, setUnavailable] = useState(false);
  const canEdit = available && !unavailable;
  return <View style={[chatSurfaces.composer, styles.composer, { backgroundColor: t.bg, borderColor: t.line }]}>
    {!canEdit ? <>
      <Text accessibilityLiveRegion="polite" style={[TYPE.body, { color: t.ink }]}>
        이 편지는 닫혔어요.
      </Text>
      <View style={styles.actions}><Button label="편지로 돌아가기" onPress={onReturn} /></View>
    </> : <>
      <TextInput value={draft} onChangeText={setDraft} multiline maxLength={LETTER_TASTE_LIMIT}
        accessibilityLabel="갈피에게 바로잡을 내 취향" placeholder={'예) ' + LETTER_TASTE_EXAMPLE}
        placeholderTextColor={t.sub} style={[TYPE.body, styles.input, { backgroundColor: t.fill, color: t.ink }]} />
      <View style={styles.privacy}>
        <Ionicons accessible={false} name="lock-closed-outline" size={15} color={t.sub} />
        <Text style={[TYPE.caption, styles.flex, { color: t.sub }]}>갈피만 기억해요. 이 기준은 상대에게 보이지 않아요.</Text>
      </View>
      <View style={styles.actions}>
        <Pressable accessibilityRole="button" onPress={onReturn} style={styles.cancel}>
          <Text style={[TYPE.action, { color: t.sub }]}>취소</Text>
        </Pressable>
        <Button label="내 소개 기준으로 저장" disabled={!draft.trim()} onPress={() => {
          Keyboard.dismiss();
          if (save(letterId, draft)) onReturn();
          else setUnavailable(true);
        }} />
      </View>
    </>}
  </View>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  prompt: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.s, marginTop: SPACE.l, paddingRight: SPACE.m },
  bubble: { flex: 1, maxWidth: 320, padding: SPACE.m, gap: SPACE.s },
  quote: { borderLeftWidth: 2, paddingLeft: SPACE.s },
  composer: { padding: SPACE.m, gap: SPACE.s },
  input: { minHeight: 56, maxHeight: 104, paddingHorizontal: SPACE.m, paddingVertical: SPACE.s, borderRadius: 12, textAlignVertical: 'top' },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  actions: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  cancel: { minHeight: 44, minWidth: 54, alignItems: 'center', justifyContent: 'center' },
});
