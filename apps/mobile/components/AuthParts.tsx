import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import { COLORS, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';

/**
 * 계정 화면 본문 아래의 안내 — 상자 없이 선으로 나누고 아이콘을 앞에 둔다(본인인증 안내와 같은 모양, 운영자 2026-12-27).
 * 간격은 docs/agent/typography.md: 설명 → 선 24, 선 → 안내 24, 제목 → 설명 4
 */
export function AuthNotice({ icon, title, body, action }: {
  icon: 'alert-circle-outline' | 'information-circle-outline' | 'help-circle-outline';
  title: string;
  body: string;
  action?: { label: string; onPress: () => void };
}) {
  return (
    <View accessibilityRole="alert" style={styles.notice}>
      <Ionicons name={icon} size={22} color={COLORS.ink} style={styles.icon} />
      <View style={styles.flex}>
        <Text style={styles.title}>{title}</Text>
        <Text style={styles.body}>{body}</Text>
        {action && <Pressable accessibilityRole="button" style={styles.action} onPress={action.onPress}>
          <Text style={styles.actionText}>{action.label}</Text>
          <Ionicons name="chevron-forward" size={16} color={COLORS.ink} />
        </Pressable>}
      </View>
    </View>
  );
}

/** 계정 버튼 아래 한 줄 — 막힌 사람이 갈 곳 */
export function FooterLink({ label, onPress, expanded }: { label: string; onPress: () => void; expanded?: boolean }) {
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }} style={styles.link} onPress={onPress}>
      <Text style={styles.linkText}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  notice: { flexDirection: 'row', gap: SPACE.m, marginTop: SPACE.xl, paddingTop: SPACE.xl, borderTopWidth: 1, borderTopColor: COLORS.line },
  icon: { marginTop: 1 },
  flex: { flex: 1, minWidth: 0 },
  title: { ...TYPE.label, color: COLORS.ink },
  body: { ...TYPE.supporting, color: COLORS.sub, marginTop: SPACE.xs },
  action: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, alignSelf: 'flex-start' },
  actionText: { ...TYPE.action, color: COLORS.ink },
  link: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  linkText: { ...TYPE.supporting, color: COLORS.sub, textDecorationLine: 'underline' },
});
