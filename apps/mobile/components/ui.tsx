import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, type StyleProp, StyleSheet, Switch, type SwitchProps, type TextStyle, View, type ViewStyle } from 'react-native';
import { type Edge, SafeAreaView } from 'react-native-safe-area-context';
import { TYPE, RADIUS, SPACE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Screen({ children, edges = ['top'] }: { children: ReactNode; edges?: Edge[] }) {
  const t = useTheme();
  return (
    <SafeAreaView edges={edges} style={[styles.flex, { backgroundColor: t.bg }]}>
      {children}
    </SafeAreaView>
  );
}

/** 탭 화면의 큰 제목 — 카톡의 "친구", "채팅"처럼 */
export function TabTitle({ title, right }: { title: string; right?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={styles.tabTitle}>
      <Text style={[styles.tabTitleText, { color: t.ink }]}>{title}</Text>
      {right}
    </View>
  );
}

export function Header({ title, onBack, right, divider = true }: { title: string; onBack?: () => void; right?: ReactNode; divider?: boolean }) {
  const t = useTheme();
  return (
    <View style={[styles.header, { borderBottomColor: t.line }, !divider && styles.noDivider]}>
      <View style={styles.headerSide}>
        {onBack ? <IconButton name="chevron-back" label="뒤로" onPress={onBack} /> : null}
      </View>
      <Text style={[styles.headerTitle, { color: t.ink }]} numberOfLines={1}>
        {title}
      </Text>
      <View style={[styles.headerSide, styles.headerRight]}>{right}</View>
    </View>
  );
}

export function IconButton({
  name,
  label,
  onPress,
  size = 22,
  edge,
}: {
  name: IconName;
  label: string;
  onPress: () => void;
  size?: number;
  edge?: 'left' | 'right';
}) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={8}
      style={edge ? [styles.edgeButton, { alignItems: edge === 'left' ? 'flex-start' : 'flex-end' }] : styles.iconButton}>
      <Ionicons name={name} size={size} color={t.ink} />
    </Pressable>
  );
}

export function SectionLabel({ children }: { children: string }) {
  const t = useTheme();
  return <Text style={[styles.section, { color: t.sub }]}>{children}</Text>;
}

export function Card({
  children,
  style,
  onPress,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  const t = useTheme();
  const base = [styles.card, { backgroundColor: t.fill }, style];
  if (!onPress) return <View style={base}>{children}</View>;
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={base}>
      {children}
    </Pressable>
  );
}

export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  compact = false,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  compact?: boolean;
}) {
  const t = useTheme();
  // 비활성 주 버튼은 흐린 코랄 대신 회색으로 둔다 — 파스텔로 보이지 않게 (운영자 검토 2026-12-06)
  const colors = variant === 'primary' && disabled
    ? { backgroundColor: t.line, borderColor: t.line, text: t.sub }
    : {
      primary: { backgroundColor: t.mark, borderColor: t.mark, text: t.onMark },
      secondary: { backgroundColor: t.bg, borderColor: t.line, text: t.ink },
    }[variant];
  return (
    <Pressable
      accessibilityRole="button"
      disabled={disabled}
      onPress={onPress}
      hitSlop={compact ? { top: 3, bottom: 3 } : undefined}
      style={[
        styles.button,
        compact && styles.compactButton,
        {
          backgroundColor: colors.backgroundColor,
          borderColor: colors.borderColor,
          opacity: disabled && variant !== 'primary' ? 0.4 : 1,
        },
      ]}
    >
      <Text style={[variant === 'primary' ? styles.primaryButtonText : styles.buttonText, compact && TYPE.action, { color: colors.text }]}>{label}</Text>
    </Pressable>
  );
}

/** 켜고 끄기 — 손잡이는 늘 흰색 (웹 기본값은 청록색이라 고정한다, 운영자 검토 2026-12-06) */
export function Toggle(props: SwitchProps) {
  const t = useTheme();
  return <Switch trackColor={{ true: t.mark, false: t.line }} thumbColor="#FFFFFF" {...({ activeThumbColor: '#FFFFFF' } as object)} {...props} />;
}

/** 갈피의 말 — 세계관은 여기에만 담는다 (갈피 문서 2.7). 글꼴은 다른 글자와 같은 Pretendard */
export function GalpiText({
  children,
  style,
  numberOfLines,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
  numberOfLines?: number;
}) {
  const t = useTheme();
  return (
    <Text numberOfLines={numberOfLines} style={[styles.galpiText, { color: t.ink }, style]}>
      {children}
    </Text>
  );
}

export function Empty({ text }: { text: string }) {
  const t = useTheme();
  return <Text style={[styles.empty, { color: t.sub }]}>{text}</Text>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tabTitle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: SPACE.l,
    paddingTop: SPACE.m,
    paddingBottom: SPACE.s,
  },
  tabTitleText: TYPE.title,
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.s,
    minHeight: 48,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  noDivider: { borderBottomWidth: 0 },
  headerSide: { width: 64, flexDirection: 'row', alignItems: 'center' },
  headerRight: { justifyContent: 'flex-end' },
  headerTitle: { ...TYPE.heading, flex: 1, textAlign: 'center' },
  iconButton: { padding: SPACE.xs },
  edgeButton: { width: 44, minHeight: 44, justifyContent: 'center' },
  section: { ...TYPE.caption, marginTop: SPACE.l, marginBottom: SPACE.s, paddingHorizontal: SPACE.l },
  card: {
    borderRadius: RADIUS.card,
    padding: SPACE.m,
    marginHorizontal: SPACE.l,
    marginBottom: SPACE.s,
  },
  button: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: RADIUS.chip,
    borderWidth: 1,
    paddingVertical: SPACE.m,
  },
  compactButton: { flex: 0, minHeight: 38, paddingVertical: SPACE.xs, borderRadius: 8 },
  primaryButtonText: { ...TYPE.primaryButton, textAlign: 'center' },
  buttonText: TYPE.action,
  galpiText: TYPE.body,
  empty: { ...TYPE.supporting, paddingHorizontal: SPACE.l, paddingVertical: SPACE.m },
});
