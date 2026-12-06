import { Ionicons } from '@expo/vector-icons';
import { POLICY } from '@prologue/shared/policy';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import type { GalpiMessage } from '../domain/types';
import { untilLabel } from '../domain/time';
import { useAppStore } from '../state/app-store';
import { RADIUS, SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';

/** 갈피의 구독 권유. 거절하면 7일, "한동안 묻지 않기"면 30일 다시 권하지 않는다 (컨셉 v2 5.2·5.4) */
export function SubscriptionOfferCard({ message, style }: { message: Extract<GalpiMessage, { kind: 'subscriptionOffer' }>; style: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const router = useRouter();
  const answer = useAppStore(s => s.answerSubscriptionOffer);
  const member = useAppStore(s => s.galpiChatAccess === 'member');
  const trialEndsAt = useAppStore(s => s.trialEndsAt);
  const trial = message.offer === 'trial';
  const { later, mute } = POLICY.membership.pitchRestDays;
  const body = trial
    ? `${POLICY.trial.days}일 체험이 있어요. 그동안 언제든 제게 먼저 말을 걸 수 있고, 연결권 ${POLICY.trial.tickets}장을 받아요. 끝나도 자동으로 결제되지 않아요.`
    : '체험이 내일 끝나요. 이어 가고 싶으면 구독을 고를 수 있어요. 그대로 두면 무료로 돌아가고, 결제는 되지 않아요.';
  const settled = member ? '멤버십으로 이어 가고 있어요.'
    : message.answer === 'later' ? `알겠어요. ${later}일 동안은 다시 권하지 않을게요.`
    : message.answer === 'mute' ? `알겠어요. ${mute}일 동안은 묻지 않을게요.`
    : trial && trialEndsAt !== null ? `체험을 시작했어요${trialEndsAt > Date.now() ? ` · ${untilLabel(new Date(trialEndsAt))}` : ''}`
    : null;

  return <View style={[styles.card, style]}>
    <View style={styles.caption}>
      <Ionicons name="sparkles-outline" size={14} color={t.sub} />
      <Text style={[TYPE.caption, { color: t.sub }]}>{trial ? '무료 체험' : '체험 안내'}</Text>
    </View>
    <Text style={[TYPE.body, { color: t.ink }]}>{body}</Text>
    {settled ? <Text style={[TYPE.supporting, styles.settled, { color: t.sub, borderTopColor: t.line }]}>{settled}</Text> : <>
      <View style={[styles.actions, { borderTopColor: t.line }]}>
        <Pressable accessibilityRole="button" onPress={() => answer(message.id, 'later')} style={styles.secondary}>
          <Text style={[TYPE.action, { color: t.sub }]}>괜찮아요</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={() => trial ? answer(message.id, 'accepted') : router.push('/shop/membership')}
          style={[styles.primary, { backgroundColor: t.ink }]}>
          <Text style={[TYPE.action, { color: t.onInk }]}>{trial ? '체험 시작하기' : '멤버십 보기'}</Text>
        </Pressable>
      </View>
      <Pressable accessibilityRole="button" accessibilityHint={`${mute}일 동안 구독을 권하지 않아요`}
        onPress={() => answer(message.id, 'mute')} style={styles.mute}>
        <Text style={[TYPE.caption, { color: t.sub }]}>한동안 묻지 않기</Text>
      </Pressable>
    </>}
  </View>;
}

const styles = StyleSheet.create({
  card: { flexShrink: 1, minWidth: 0, padding: SPACE.l, gap: SPACE.xs },
  caption: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, marginBottom: SPACE.s },
  actions: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, marginTop: SPACE.s, paddingTop: SPACE.s, borderTopWidth: StyleSheet.hairlineWidth },
  secondary: { minWidth: 72, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  primary: { flex: 1, minHeight: 44, borderRadius: RADIUS.chip, alignItems: 'center', justifyContent: 'center' },
  mute: { alignSelf: 'center', minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACE.m },
  settled: { marginTop: SPACE.s, paddingTop: SPACE.s, borderTopWidth: StyleSheet.hairlineWidth },
});
