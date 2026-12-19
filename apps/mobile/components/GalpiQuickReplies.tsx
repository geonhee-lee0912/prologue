import { Ionicons } from '@expo/vector-icons';
import type { GalpiQuickReplyDto } from '@prologue/shared';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleSheet, View } from 'react-native';
import { RADIUS, SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';

/** 갈피 말풍선 아래에 붙는 자리 — 아바타 폭만큼 들인다 */
const BUBBLE_INSET = 44;

function Chip({ label, onPress, quiet }: { label: string; onPress: () => void; quiet?: boolean }) {
  const t = useTheme();
  return <Pressable accessibilityRole="button" onPress={onPress}
    style={({ pressed }) => [styles.chip, { borderColor: quiet ? 'transparent' : t.line, backgroundColor: quiet ? 'transparent' : t.bg, opacity: pressed ? 0.6 : 1 }]}>
    <Text style={[TYPE.action, { color: quiet ? t.sub : t.ink }]}>{label}</Text>
  </Pressable>;
}

/**
 * 갈피가 건넨 버튼 — 말풍선 바로 아래 (에이전트 설계 8장). 고르면 그 말이 내 말로 들어가고 버튼은 사라진다.
 * 구독 이야기는 앱의 구독 카드로 받는다 (12장)
 */
export function GalpiQuickReplies({ reply, onAnswer }: { reply: GalpiQuickReplyDto; onAnswer: (key: string) => void }) {
  const t = useTheme();
  const router = useRouter();
  if (reply.type === 'membership_pitch') {
    return <View style={[styles.pitch, { backgroundColor: t.bg, borderColor: t.line }]}>
      <View style={styles.caption}>
        <Ionicons name="sparkles-outline" size={14} color={t.sub} />
        <Text style={[TYPE.caption, { color: t.sub }]}>멤버십</Text>
      </View>
      <Pressable accessibilityRole="button" onPress={() => router.push('/shop/membership')} style={styles.link}>
        <Text style={[TYPE.label, { color: t.ink }]}>멤버십 보기 ›</Text>
      </Pressable>
      <View style={[styles.pitchActions, { borderTopColor: t.line }]}>
        {reply.options.map(option => <Chip key={option.key} label={option.label} quiet onPress={() => onAnswer(option.key)} />)}
      </View>
    </View>;
  }
  return <View style={styles.row}>
    {reply.options.map(option => <Chip key={option.key} label={option.label} onPress={() => onAnswer(option.key)} />)}
  </View>;
}

/** 갈피의 질문을 건너뛴다 — 답하기 싫은 질문이 반드시 나온다 (화면 흐름 설계) */
export function GalpiSkip({ label, onPress }: { label: string; onPress: () => void }) {
  return <View style={styles.row}><Chip label={label} quiet onPress={onPress} /></View>;
}

/**
 * 갈피가 답을 적는 동안 — 태엽이 천천히 돈다. 사람인 척하는 "입력 중…"이 아니라 갈피 세계 안의 일 (에이전트 설계 7.3).
 * 움직임 줄이기를 켠 사람에게는 돌리지 않는다
 */
export function GalpiWriting() {
  const t = useTheme();
  const turn = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    let loop: Animated.CompositeAnimation | null = null;
    let live = true;
    void AccessibilityInfo.isReduceMotionEnabled().then(reduce => {
      if (!live || reduce) return;
      loop = Animated.loop(Animated.timing(turn, { toValue: 1, duration: 2400, easing: Easing.linear, useNativeDriver: true }));
      loop.start();
    }).catch(() => undefined);
    return () => { live = false; loop?.stop(); };
  }, [turn]);
  const rotate = turn.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  return <View style={styles.writing} accessibilityLiveRegion="polite">
    <Animated.View style={{ transform: [{ rotate }] }}>
      <Ionicons name="key-outline" size={14} color={t.sub} />
    </Animated.View>
    <Text style={[TYPE.caption, { color: t.sub }]}>갈피가 적고 있어요</Text>
  </View>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs, marginLeft: BUBBLE_INSET, marginTop: SPACE.xs },
  chip: { minHeight: 40, justifyContent: 'center', borderRadius: RADIUS.chip, paddingHorizontal: SPACE.m, borderWidth: StyleSheet.hairlineWidth },
  pitch: { marginLeft: BUBBLE_INSET, marginTop: SPACE.xs, maxWidth: 280, padding: SPACE.m, paddingBottom: SPACE.xs, gap: SPACE.xs,
    borderRadius: RADIUS.chip, borderWidth: StyleSheet.hairlineWidth },
  caption: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  link: { minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start' },
  pitchActions: { flexDirection: 'row', gap: SPACE.xs, borderTopWidth: StyleSheet.hairlineWidth, paddingTop: SPACE.xs },
  writing: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, marginLeft: BUBBLE_INSET, paddingVertical: SPACE.xs },
});
