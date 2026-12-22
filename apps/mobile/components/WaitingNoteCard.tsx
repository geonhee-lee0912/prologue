import { Ionicons } from '@expo/vector-icons';
import { GALPI_COPY } from '@prologue/shared';
import { POLICY } from '@prologue/shared/policy';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { partnerPassStreak } from '../domain/letter-wait';
import { untilLabel } from '../domain/time';
import { useAppStore } from '../state/app-store';
import { SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';

/**
 * 편지 없이 오래 기다렸을 때 갈피의 알림 (컨셉 v2 3.5). 숫자 없이 사실만 말하고, 본인이 고를 수 있는 길을 권한다.
 * 기준은 갈피가 몰래 낮추지 않는다 — 넓힐지는 본인이 정한다
 */
export function WaitingNoteCard({ rewardUntil, fromServer = false, style }: {
  rewardUntil?: string;
  /** 서버의 갈피가 한 말 — 가벼운 소개는 아직 서버에 없어 권하지 않는다 */
  fromServer?: boolean;
  style: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const router = useRouter();
  // 자주 넘겨지는 사람에게는 가벼운 소개를 권하지 않는다 (컨셉 v2 3.5 ②)
  const lightIntroOff = useAppStore(s => !fromServer && !s.settings.lightIntroExposure && partnerPassStreak(s.letters).length < POLICY.waiting.passStreakForHelp);

  return <View style={[styles.card, style]}>
    <View style={styles.caption}>
      <Ionicons name="hourglass-outline" size={14} color={t.sub} />
      <Text style={[TYPE.caption, { color: t.sub }]}>기다림</Text>
    </View>
    <Text style={[TYPE.body, { color: t.ink }]}>{GALPI_COPY.conduct.waiting}</Text>
    <Text style={[TYPE.supporting, { color: t.sub }]}>만날 지역이나 나이 범위를 조금 넓히면 만날 수 있는 분이 늘어요. 그대로 기다려도 괜찮아요.</Text>
    {rewardUntil && <Text style={[TYPE.supporting, { color: t.ink }]}>
      기다려 주신 만큼 멤버십을 {POLICY.waiting.rewardDays}일 더 드렸어요. 이용 기간이 {untilLabel(new Date(rewardUntil))}로 늘었어요.
    </Text>}
    <View style={[styles.links, { borderTopColor: t.line }]}>
      <Pressable accessibilityRole="button" onPress={() => router.push('/me/introduction-settings')} style={styles.link}>
        <Text style={[TYPE.action, { color: t.ink }]}>소개 기준 보기</Text>
        <Ionicons name="chevron-forward" size={16} color={t.sub} />
      </Pressable>
      {lightIntroOff && <Pressable accessibilityRole="button" onPress={() => router.push('/light-intro')} style={styles.link}>
        <Text style={[TYPE.action, { color: t.ink }]}>가벼운 소개 알아보기</Text>
        <Ionicons name="chevron-forward" size={16} color={t.sub} />
      </Pressable>}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  card: { flexShrink: 1, minWidth: 0, padding: SPACE.l, gap: SPACE.s },
  caption: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  links: { marginTop: SPACE.xs, paddingTop: SPACE.xs, borderTopWidth: StyleSheet.hairlineWidth },
  link: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
