import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps, ReactNode } from 'react';
import { Pressable, type StyleProp, StyleSheet, type SwitchProps, type TextStyle, View, type ViewStyle } from 'react-native';
import { type Edge, SafeAreaView } from 'react-native-safe-area-context';
import { GUTTER, TYPE, SPACE, RADIUS } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';
import { Button as DsButton } from './ds/Button';
import { Switch as DsSwitch } from './ds/Form';
import { Box, ListHeader } from './ds/List';
import { Result } from './ds/Status';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export function Screen({ children, edges = ['top'] }: { children: ReactNode; edges?: Edge[] }) {
  const t = useTheme();
  return (
    <SafeAreaView edges={edges} style={[styles.flex, { backgroundColor: t.bg }]}>
      {children}
    </SafeAreaView>
  );
}

/** 탭 화면의 큰 제목 — 22 굵게, 좌우 24 */
export function TabTitle({ title, right }: { title: string; right?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={styles.tabTitle}>
      <Text accessibilityRole="header" style={[styles.tabTitleText, { color: t.ink }]}>{title}</Text>
      {right}
    </View>
  );
}

/**
 * 상단 바 — 높이 56, 아래 선 없음 (디자인 시스템 2026-12-27, 토스 TDS).
 * 왼쪽은 뒤로(꺾쇠) 또는 닫기 아이콘만, 제목은 가운데 18 굵게.
 */
export function Header({ title, onBack, right, divider = false, close = false }: { title: string; onBack?: () => void; right?: ReactNode; divider?: boolean; close?: boolean }) {
  const t = useTheme();
  return (
    <View style={[styles.header, divider && { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: t.line }]}>
      <View style={styles.headerSide}>
        {onBack ? <IconButton name={close ? 'close' : 'chevron-back'} label={close ? '닫기' : '뒤로'} onPress={onBack} /> : null}
      </View>
      <Text accessibilityRole="header" style={[styles.headerTitle, { color: t.ink }]} numberOfLines={1}>
        {title}
      </Text>
      <View style={[styles.headerSide, styles.headerRight]}>{right}</View>
    </View>
  );
}

/** 아이콘 버튼 — 아이콘 24, 눌리는 범위 48. fill 이면 회색 칠함(사진 위) */
export function IconButton({
  name,
  label,
  onPress,
  size = 24,
  edge,
  fill = false,
  color,
}: {
  name: IconName;
  label: string;
  onPress: () => void;
  size?: number;
  edge?: 'left' | 'right';
  fill?: boolean;
  color?: string;
}) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
      style={({ pressed }) => [
        styles.iconButton,
        edge && { alignItems: edge === 'left' ? 'flex-start' : 'flex-end' },
        fill && { backgroundColor: t.fill },
        pressed && styles.iconPressed,
        pressed && !fill && { backgroundColor: t.fill },
      ]}>
      <Ionicons name={name} size={size} color={color ?? t.ink} />
    </Pressable>
  );
}

/** 구역 머리 — 디자인 시스템의 ListHeader 와 같다 */
export function SectionLabel({ children }: { children: string }) {
  return <ListHeader title={children} />;
}

/** 회색 상자 — 둥글기 16 · 안쪽 16. 좌우는 화면 여백 24 */
export function Card({
  children,
  style,
  onPress,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
}) {
  return <Box style={[styles.card, style]} onPress={onPress}>{children}</Box>;
}

/**
 * 예전 버튼 이름 — 디자인 시스템 버튼으로 그린다. 새 화면은 components/ds 의 Button 을 쓴다.
 * secondary 는 옅은 회색 바탕(선 없음), compact 는 38 높이 글자만큼.
 */
export function Button({
  label,
  onPress,
  variant = 'primary',
  disabled,
  compact = false,
  loading,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary';
  disabled?: boolean;
  compact?: boolean;
  loading?: boolean;
}) {
  return <DsButton label={label} onPress={onPress} kind={variant} disabled={disabled} loading={loading}
    size={compact ? 38 : 56} display={compact ? 'inline' : 'block'} />;
}

/** 켜고 끄기 — 디자인 시스템 스위치(50×30, 켜짐 코랄) */
export function Toggle({ value, onValueChange, disabled, accessibilityLabel }: SwitchProps) {
  return <DsSwitch value={!!value} onValueChange={onValueChange ? v => void onValueChange(v) : undefined} disabled={disabled ?? undefined} accessibilityLabel={accessibilityLabel} />;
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

/** 빈 목록 — 가운데 정렬 안내 (디자인 시스템 빈 화면) */
export function Empty({ text, icon }: { text: string; icon?: IconName }) {
  return <Result icon={icon} title={text} style={styles.empty} />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  tabTitle: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingLeft: GUTTER.screen,
    paddingRight: SPACE.m,
    minHeight: 56,
    paddingTop: SPACE.s,
  },
  tabTitleText: TYPE.title,
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: SPACE.xs,
    height: 56,
  },
  headerSide: { width: 96, flexDirection: 'row', alignItems: 'center' },
  headerRight: { justifyContent: 'flex-end', paddingRight: SPACE.s },
  headerTitle: { ...TYPE.heading, flex: 1, textAlign: 'center' },
  iconButton: { width: 48, height: 48, borderRadius: RADIUS.chip, alignItems: 'center', justifyContent: 'center' },
  iconPressed: { transform: [{ scale: 0.9 }] },
  card: { marginHorizontal: GUTTER.screen, marginBottom: SPACE.s },
  galpiText: TYPE.body,
  empty: { paddingVertical: SPACE.xxl },
});
