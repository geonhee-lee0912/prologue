import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Keyboard, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Toggle } from './ui';
import type { GalpiMessage } from '../domain/types';
import { findNewsQuestion } from '../mock/news-questions';
import { MAX_QUESTION_REPLY, useAppStore } from '../state/app-store';
import { RADIUS, SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text, TextInput } from './AppText';

/**
 * 갈피가 대화에서 소식 질문 하나를 묻는다 (컨셉 v2 7장).
 * 답하면 "소식에도 익명으로 올릴까요?"를 묻고, 처음 묻는 자리에서는 소식에 쓴 답도 갈피가 읽는다는 걸 알리고 끌 수 있게 한다
 */
export function NewsQuestionCard({ message, style }: { message: Extract<GalpiMessage, { kind: 'newsQuestion' }>; style: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const router = useRouter();
  const [draft, setDraft] = useState('');
  const answer = useAppStore(s => s.answerNewsQuestion);
  const share = useAppStore(s => s.shareNewsAnswer);
  const postedInNews = useAppStore(s => !!s.questionActivity[message.questionId]?.answer);
  const galpiReads = useAppStore(s => s.settings.newsToGalpi !== false);
  const setSetting = useAppStore(s => s.setSetting);
  const question = findNewsQuestion(message.questionId);
  if (!question) return null;
  const canSend = !!draft.trim();
  function send() {
    if (!canSend) return;
    answer(message.id, draft);
    setDraft('');
    Keyboard.dismiss();
  }
  const openNews = () => router.push({ pathname: '/news/[id]', params: { id: question.id } });

  return <View style={[styles.card, style]}>
    <View style={styles.caption}>
      <Ionicons name="newspaper-outline" size={14} color={t.sub} />
      <Text style={[TYPE.caption, { color: t.sub }]}>소식 질문</Text>
    </View>
    <Text style={[TYPE.body, { color: t.ink }]}>요즘 소식에서 다들 답하는 질문이 있어요. {question.prompt}</Text>
    {!message.answer ? <View style={[styles.compose, { backgroundColor: t.fill }]}>
      <TextInput accessibilityLabel="갈피에게 소식 질문 답하기" placeholder="한 줄로 답하기" placeholderTextColor={t.sub}
        value={draft} onChangeText={setDraft} maxLength={MAX_QUESTION_REPLY} returnKeyType="done" onSubmitEditing={send}
        style={[styles.input, { color: t.ink }]} />
      <Pressable accessibilityRole="button" accessibilityLabel="답 보내기" disabled={!canSend} onPress={send} style={styles.send}>
        <Text style={[TYPE.action, { color: canSend ? t.mark : t.sub }]}>보내기</Text>
      </Pressable>
    </View> : <View style={[styles.mine, { backgroundColor: t.fill }]}>
      <Text style={[TYPE.caption, { color: t.sub }]}>내 답</Text>
      <Text style={[TYPE.body, { color: t.ink }]}>{message.answer}</Text>
    </View>}

    {message.answer && !message.share && (postedInNews
      ? <Text style={[TYPE.supporting, { color: t.sub }]}>고마워요. 소식에는 이미 이 질문에 답을 남겼네요.</Text>
      : <View style={[styles.divided, { borderTopColor: t.line }]}>
        <Text style={[TYPE.body, { color: t.ink }]}>고마워요. 이 답을 소식에도 익명으로 올릴까요? 성별만 함께 보이고, 누가 썼는지는 보이지 않아요.</Text>
        <View style={styles.actions}>
          <Pressable accessibilityRole="button" onPress={() => share(message.id, 'kept')} style={styles.secondary}>
            <Text style={[TYPE.action, { color: t.sub }]}>저만 알게요</Text>
          </Pressable>
          <Pressable accessibilityRole="button" onPress={() => share(message.id, 'posted')} style={[styles.primary, { backgroundColor: t.ink }]}>
            <Text style={[TYPE.action, { color: t.onInk }]}>소식에 올리기</Text>
          </Pressable>
        </View>
      </View>)}
    {message.share === 'kept' && <Text style={[TYPE.supporting, { color: t.sub }]}>알겠어요. 이 답은 저만 알고 있을게요.</Text>}
    {message.share === 'posted' && <Pressable accessibilityRole="button" onPress={openNews} style={styles.link}>
      <Text style={[TYPE.action, { color: t.ink }]}>소식에 익명으로 올렸어요 · 보러 가기</Text>
      <Ionicons name="chevron-forward" size={16} color={t.sub} />
    </Pressable>}

    {message.askConsent && message.answer && <View style={[styles.consent, { backgroundColor: t.fill }]}>
      <View style={styles.switchRow}>
        <Text style={[TYPE.label, styles.flex, { color: t.ink }]}>소식 답도 갈피가 읽기</Text>
        <Toggle accessibilityLabel="소식 답도 갈피가 읽기" value={galpiReads}
          onValueChange={value => setSetting('newsToGalpi', value)} trackColor={{ true: t.mark, false: t.line }} />
      </View>
      <Text style={[TYPE.supporting, { color: t.sub }]}>소식에 직접 쓴 답도 제가 읽고 다음 소개에 참고해요. 원하지 않으면 끄세요. 설정에서 언제든 바꿀 수 있어요.</Text>
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  card: { flexShrink: 1, minWidth: 0, padding: SPACE.l, gap: SPACE.s },
  caption: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  compose: { flexDirection: 'row', alignItems: 'center', borderRadius: RADIUS.chip, paddingHorizontal: SPACE.m },
  input: { flex: 1, minWidth: 0, height: 48 },
  send: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  mine: { borderRadius: RADIUS.chip, padding: SPACE.m, gap: SPACE.xs },
  divided: { marginTop: SPACE.xs, paddingTop: SPACE.s, borderTopWidth: StyleSheet.hairlineWidth, gap: SPACE.s },
  actions: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  secondary: { minWidth: 72, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  primary: { flex: 1, minHeight: 44, borderRadius: RADIUS.chip, alignItems: 'center', justifyContent: 'center' },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  consent: { padding: SPACE.m, gap: SPACE.xs, borderRadius: RADIUS.chip },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, minHeight: 44 },
  flex: { flex: 1 },
});
