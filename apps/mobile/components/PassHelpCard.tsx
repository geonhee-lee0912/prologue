import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Toggle } from './ui';
import type { GalpiMessage } from '../domain/types';
import { useAppStore } from '../state/app-store';
import { RADIUS, SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';

/**
 * 연속으로 넘겨졌을 때 갈피가 먼저 묻는 도움 (컨셉 v2 3.5 ②·3.6 갈피의 솔직함).
 * 먼저 묻고 말한다 · 바꿀 수 있는 것(사진의 종류·구성, 소개 이야기)만 말하고 얼굴·키는 평가하지 않는다 · 싫다고 하면 멈춘다.
 * 상대가 넘긴 이유는 받지 않으므로 이유를 아는 척하지 않는다
 */
export function PassHelpCard({ message, style }: { message: Extract<GalpiMessage, { kind: 'passHelp' }>; style: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const router = useRouter();
  const answer = useAppStore(s => s.answerPassHelp);
  const leadWithStory = useAppStore(s => !!s.settings.leadWithStory);
  const setSetting = useAppStore(s => s.setSetting);

  return <View style={[styles.card, style]}>
    <View style={styles.caption}>
      <Ionicons name="color-wand-outline" size={14} color={t.sub} />
      <Text style={[TYPE.caption, { color: t.sub }]}>같이 다듬기</Text>
    </View>
    <Text style={[TYPE.body, { color: t.ink }]}>최근 소개가 대화로 이어지지 않았죠. 상대가 넘긴 이유는 받지 않아서 저도 알지 못해요. 원하면 사진과 소개 이야기에서 다듬을 만한 점을 같이 볼까요? 얼굴이나 키처럼 바꿀 수 없는 건 이야기하지 않아요.</Text>
    {!message.answer && <View style={[styles.actions, { borderTopColor: t.line }]}>
      <Pressable accessibilityRole="button" onPress={() => answer(message.id, 'no')} style={styles.secondary}>
        <Text style={[TYPE.action, { color: t.sub }]}>괜찮아요</Text>
      </Pressable>
      <Pressable accessibilityRole="button" onPress={() => answer(message.id, 'yes')} style={[styles.primary, { backgroundColor: t.ink }]}>
        <Text style={[TYPE.action, { color: t.onInk }]}>같이 볼래요</Text>
      </Pressable>
    </View>}
    {message.answer === 'no' && <Text style={[TYPE.supporting, styles.divided, { color: t.sub, borderTopColor: t.line }]}>알겠어요. 필요하면 언제든 말해 주세요.</Text>}
    {message.answer === 'yes' && <View style={[styles.helps, styles.divided, { borderTopColor: t.line }]}>
      <Help title="사진 다듬기" body="얼굴을 평가하려는 게 아니에요. 표정이 잘 보이는 밝은 사진, 좋아하는 일을 하는 사진처럼 종류를 섞으면 나를 더 잘 보여 줄 수 있어요."
        action="사진 고치기" onPress={() => router.push({ pathname: '/me/write-profile', params: { mode: 'edit' } })} />
      <Help title="소개 이야기 다듬기" body="요즘 즐기는 일이나 주말을 보내는 방식을 한두 문장 더하면, 상대가 말을 걸 거리가 생겨요."
        action="내 편지 미리보기" onPress={() => router.push('/me/letter-preview')} />
      <View style={[styles.help, { backgroundColor: t.fill }]}>
        <View style={styles.switchRow}>
          <Text style={[TYPE.label, styles.flex, { color: t.ink }]}>이야기 먼저 보여 주기</Text>
          <Toggle accessibilityLabel="편지에서 이야기 먼저 보여 주기" value={leadWithStory}
            onValueChange={value => setSetting('leadWithStory', value)} trackColor={{ true: t.mark, false: t.line }} />
        </View>
        <Text style={[TYPE.supporting, { color: t.sub }]}>상대에게 가는 편지에서 두 분이 맞는 이유와 내 이야기를 사진보다 먼저 보여 줘요. 내 편지 미리보기에서 언제든 끌 수 있어요.</Text>
      </View>
    </View>}
  </View>;
}

function Help({ title, body, action, onPress }: { title: string; body: string; action: string; onPress: () => void }) {
  const t = useTheme();
  return <View style={[styles.help, { backgroundColor: t.fill }]}>
    <Text style={[TYPE.label, { color: t.ink }]}>{title}</Text>
    <Text style={[TYPE.supporting, { color: t.sub }]}>{body}</Text>
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.link}>
      <Text style={[TYPE.action, { color: t.ink }]}>{action}</Text>
      <Ionicons name="chevron-forward" size={16} color={t.sub} />
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  card: { flexShrink: 1, minWidth: 0, padding: SPACE.l, gap: SPACE.s },
  caption: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  actions: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, marginTop: SPACE.xs, paddingTop: SPACE.s, borderTopWidth: StyleSheet.hairlineWidth },
  secondary: { minWidth: 72, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  primary: { flex: 1, minHeight: 44, borderRadius: RADIUS.chip, alignItems: 'center', justifyContent: 'center' },
  divided: { marginTop: SPACE.xs, paddingTop: SPACE.s, borderTopWidth: StyleSheet.hairlineWidth },
  helps: { gap: SPACE.s },
  help: { padding: SPACE.m, gap: SPACE.xs, borderRadius: RADIUS.chip },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, minHeight: 44 },
  flex: { flex: 1 },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
