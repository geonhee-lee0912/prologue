import { Ionicons } from '@expo/vector-icons';
import type { GalpiQuickReplyDto } from '@prologue/shared';
import { useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, ScrollView, StyleSheet, View } from 'react-native';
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
/**
 * 선택지 모양 시안 (운영자 검토 2026-12-19) — 하나로 정하면 나머지는 지운다.
 * chips 지금 · list 세로 목록 · attached 말풍선에 붙은 버튼 · grid 두 줄 격자 · dock 입력창 위 추천 답
 */
export type QuickReplyLook = 'chips' | 'list' | 'attached' | 'grid' | 'dock'
  // 세로 목록 다듬기 (운영자 검토 2026-12-19 두 번째) — 한 장 카드 · 동그라미 · 가벼운 테두리 · 내 말 후보
  | 'list-card' | 'list-radio' | 'list-outline' | 'list-mine';

export function GalpiQuickReplies({ reply, onAnswer, look = 'chips', width = 260, mine }: {
  reply: GalpiQuickReplyDto; onAnswer: (key: string) => void; look?: QuickReplyLook; width?: number;
  /** 내 말풍선 색 — 'list-mine' 에서 아직 보내지 않은 내 말처럼 보이게 */
  mine?: { bg: string; ink: string };
}) {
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
  const own = (key: string) => key === 'own';
  if (look === 'list') {
    return <View style={[styles.list, { width }]}>
      {reply.options.map(option => <Pressable key={option.key} accessibilityRole="button" onPress={() => onAnswer(option.key)}
        style={({ pressed }) => [styles.listItem, { backgroundColor: own(option.key) ? 'transparent' : t.bg, borderColor: own(option.key) ? t.line : 'transparent', opacity: pressed ? 0.6 : 1 }]}>
        <Text style={[TYPE.action, styles.flex, { color: own(option.key) ? t.sub : t.ink }]}>{option.label}</Text>
        {own(option.key) ? <Ionicons name="create-outline" size={16} color={t.sub} /> : <Ionicons name="chevron-forward" size={16} color={t.sub} />}
      </Pressable>)}
    </View>;
  }
  const picks = reply.options.filter(option => !own(option.key));
  const ownOption = reply.options.find(option => own(option.key));
  const ownLink = ownOption && <Pressable accessibilityRole="button" onPress={() => onAnswer(ownOption.key)}
    style={({ pressed }) => [styles.ownLink, { opacity: pressed ? 0.6 : 1 }]}>
    <Ionicons name="create-outline" size={15} color={t.sub} />
    <Text style={[TYPE.action, { color: t.sub }]}>{ownOption.label}</Text>
  </Pressable>;
  if (look === 'list-card') {
    return <View style={{ marginLeft: BUBBLE_INSET, marginTop: SPACE.xs, width }}>
      <View style={[styles.card, { backgroundColor: t.bg }]}>
        {picks.map((option, i) => <Pressable key={option.key} accessibilityRole="button" onPress={() => onAnswer(option.key)}
          style={({ pressed }) => [styles.cardItem, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line }, { opacity: pressed ? 0.6 : 1 }]}>
          <Text style={[TYPE.body, styles.flex, { color: t.ink }]}>{option.label}</Text>
          <Ionicons name="chevron-forward" size={16} color={t.sub} />
        </Pressable>)}
      </View>
      {ownLink}
    </View>;
  }
  if (look === 'list-radio') {
    return <View style={[styles.list, { width }]}>
      {picks.map(option => <Pressable key={option.key} accessibilityRole="button" onPress={() => onAnswer(option.key)}
        style={({ pressed }) => [styles.listItem, styles.radioItem, { backgroundColor: t.bg, borderColor: pressed ? t.mark : 'transparent' }]}>
        {({ pressed }) => <>
          <View style={[styles.radio, { borderColor: pressed ? t.mark : t.line }]}>
            {pressed && <View style={[styles.radioDot, { backgroundColor: t.mark }]} />}
          </View>
          <Text style={[TYPE.body, styles.flex, { color: t.ink }]}>{option.label}</Text>
        </>}
      </Pressable>)}
      {ownLink}
    </View>;
  }
  if (look === 'list-outline') {
    return <View style={[styles.list, { width }]}>
      {picks.map(option => <Pressable key={option.key} accessibilityRole="button" onPress={() => onAnswer(option.key)}
        style={({ pressed }) => [styles.listItem, styles.outlineItem, { borderColor: t.ink, backgroundColor: pressed ? t.bg : 'transparent' }]}>
        <Text style={[TYPE.action, styles.flex, { color: t.ink }]}>{option.label}</Text>
      </Pressable>)}
      {ownLink}
    </View>;
  }
  if (look === 'list-mine') {
    return <View style={styles.mineList}>
      <Text style={[TYPE.caption, { color: t.sub }]}>이렇게 답할 수 있어요</Text>
      {picks.map(option => <Pressable key={option.key} accessibilityRole="button" onPress={() => onAnswer(option.key)}
        style={({ pressed }) => [styles.mineItem, { backgroundColor: mine?.bg ?? t.fill, borderColor: t.sub, opacity: pressed ? 0.6 : 1 }]}>
        <Text style={[TYPE.body, { color: mine?.ink ?? t.ink }]}>{option.label}</Text>
      </Pressable>)}
      <View style={styles.mineOwn}>{ownLink}</View>
    </View>;
  }
  if (look === 'attached') {
    return <View style={[styles.attached, { width, backgroundColor: t.bg }]}>
      {reply.options.map((option, i) => <Pressable key={option.key} accessibilityRole="button" onPress={() => onAnswer(option.key)}
        style={({ pressed }) => [styles.attachedItem, i > 0 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line }, { opacity: pressed ? 0.6 : 1 }]}>
        <Text style={[TYPE.action, { color: own(option.key) ? t.sub : t.mark }]}>{option.label}</Text>
      </Pressable>)}
    </View>;
  }
  if (look === 'grid') {
    return <View style={[styles.grid, { width }]}>
      {reply.options.map(option => <Pressable key={option.key} accessibilityRole="button" onPress={() => onAnswer(option.key)}
        style={({ pressed }) => [styles.gridItem, { backgroundColor: own(option.key) ? 'transparent' : t.bg, borderColor: own(option.key) ? t.line : 'transparent', opacity: pressed ? 0.6 : 1 }]}>
        <Text style={[TYPE.action, styles.center, { color: own(option.key) ? t.sub : t.ink }]}>{option.label}</Text>
      </Pressable>)}
    </View>;
  }
  // dock 은 말풍선 아래가 아니라 입력창 위에 놓인다 — GalpiReplyDock
  if (look === 'dock') return null;
  return <View style={styles.row}>
    {reply.options.map(option => <Chip key={option.key} label={option.label} onPress={() => onAnswer(option.key)} />)}
  </View>;
}

/** 입력창 바로 위에 가로로 흐르는 추천 답 — "직접 말할래요"는 입력창이 대신한다 */
export function GalpiReplyDock({ reply, onAnswer }: { reply: GalpiQuickReplyDto; onAnswer: (key: string) => void }) {
  const t = useTheme();
  return <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dock}>
    {reply.options.filter(option => option.key !== 'own').map(option => <Pressable key={option.key} accessibilityRole="button"
      onPress={() => onAnswer(option.key)}
      style={({ pressed }) => [styles.chip, { borderColor: t.mark, backgroundColor: t.bg, opacity: pressed ? 0.6 : 1 }]}>
      <Text style={[TYPE.action, { color: t.mark }]}>{option.label}</Text>
    </Pressable>)}
  </ScrollView>;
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
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  list: { marginLeft: BUBBLE_INSET, marginTop: SPACE.xs, gap: SPACE.xs },
  listItem: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, paddingHorizontal: SPACE.m,
    borderRadius: RADIUS.chip, borderWidth: StyleSheet.hairlineWidth },
  attached: { marginLeft: BUBBLE_INSET, marginTop: 2, borderRadius: RADIUS.bubble, borderTopLeftRadius: 4, borderTopRightRadius: 4, overflow: 'hidden' },
  attachedItem: { minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE.m },
  grid: { marginLeft: BUBBLE_INSET, marginTop: SPACE.xs, flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs },
  gridItem: { width: '48.5%', minHeight: 56, alignItems: 'center', justifyContent: 'center', paddingHorizontal: SPACE.s,
    borderRadius: RADIUS.chip, borderWidth: StyleSheet.hairlineWidth },
  dock: { gap: SPACE.xs, paddingHorizontal: SPACE.xs, paddingBottom: SPACE.xs },
  ownLink: { minHeight: 40, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, alignSelf: 'flex-start', paddingHorizontal: SPACE.xs },
  card: { borderRadius: RADIUS.bubble, overflow: 'hidden' },
  cardItem: { minHeight: 48, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, paddingHorizontal: SPACE.l },
  radioItem: { minHeight: 48, gap: SPACE.s, borderWidth: 1 },
  radio: { width: 18, height: 18, borderRadius: 9, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center' },
  radioDot: { width: 8, height: 8, borderRadius: 4 },
  outlineItem: { borderWidth: 1 },
  mineOwn: { alignSelf: 'flex-end' },
  mineList: { alignItems: 'flex-end', gap: SPACE.xs, marginTop: SPACE.s, marginLeft: BUBBLE_INSET },
  mineItem: { minHeight: 40, justifyContent: 'center', paddingHorizontal: SPACE.m, borderRadius: RADIUS.bubble, borderTopRightRadius: 4,
    borderWidth: 1, borderStyle: 'dashed' },
});
