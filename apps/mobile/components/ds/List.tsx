/** 화면 제목 · 구역 머리 · 목록 줄 · 구역 나눔 · 회색 상자 — docs/agent/design-system.md */
import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { COLORS, GUTTER, RADIUS, SPACE, TYPE } from '../../theme/tokens';
import { Text } from '../AppText';

/** 상단 바 아래 화면 첫머리. 한 가지를 묻는 화면은 hero(26), 그 밖은 title(22) */
export function PageTitle({ title, description, size = 'title', children }: {
  title: string; description?: ReactNode; size?: 'hero' | 'title'; children?: ReactNode;
}) {
  return <View style={styles.pageTitle}>
    <Text accessibilityRole="header" style={[size === 'hero' ? TYPE.hero : TYPE.title, { color: COLORS.ink }]}>{title}</Text>
    {typeof description === 'string' ? <Text style={styles.pageDescription}>{description}</Text> : description}
    {children}
  </View>;
}

/** 구역 머리 — 보조 14 굵게 회색, 위 24 · 아래 8 */
export function ListHeader({ title, description, right }: { title: string; description?: string; right?: ReactNode }) {
  return <View style={styles.listHeader}>
    <View style={styles.flex}>
      <Text accessibilityRole="header" style={styles.listHeaderTitle}>{title}</Text>
      {!!description && <Text style={styles.listHeaderDescription}>{description}</Text>}
    </View>
    {right}
  </View>;
}

/**
 * 목록 줄 — 왼쪽(아이콘·사진) · 가운데(제목 + 설명) · 오른쪽(글·스위치·버튼) · 화살표.
 * 좌우 24, 위아래 16. 사진이 있는 줄은 dense 로 12.
 */
export function ListRow({ title, description, left, right, detail, arrow, onPress, dense, titleStyle, accessibilityLabel, accessibilityState, inset = true }: {
  title: ReactNode;
  description?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
  /** 오른쪽 보조 글 (예: "켜짐") */
  detail?: string;
  arrow?: boolean | 'down' | 'up';
  onPress?: () => void;
  dense?: boolean;
  titleStyle?: 'body' | 'label';
  accessibilityLabel?: string;
  accessibilityState?: { expanded?: boolean; selected?: boolean; checked?: boolean };
  /** 좌우 24를 두지 않으려면 false (이미 여백이 있는 상자 안) */
  inset?: boolean;
}) {
  const body = <>
    {left}
    <View style={styles.rowText}>
      {typeof title === 'string' ? <Text style={[titleStyle === 'label' ? TYPE.label : TYPE.body, styles.ink]}>{title}</Text> : title}
      {typeof description === 'string' ? <Text style={styles.rowDescription}>{description}</Text> : description}
    </View>
    {!!detail && <Text style={styles.detail}>{detail}</Text>}
    {right}
    {!!arrow && <Ionicons accessible={false} name={arrow === 'down' ? 'chevron-down' : arrow === 'up' ? 'chevron-up' : 'chevron-forward'} size={16} color={COLORS.placeholder} />}
  </>;
  const style = [styles.row, dense && styles.dense, !inset && styles.noInset];
  if (!onPress) return <View style={style}>{body}</View>;
  const label = accessibilityLabel ?? (typeof title === 'string' ? (detail ? `${title}, ${detail}` : title) : undefined);
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={accessibilityState} onPress={onPress}
    style={({ pressed }) => [...style, pressed && styles.pressed]}>{body}</Pressable>;
}

/** 구역 사이 회색 띠 (높이 12) */
export function SectionBand() {
  return <View accessible={false} style={styles.band} />;
}

/** 글 사이 얇은 선 — 왼쪽 24 들여 씀 */
export function Divider({ inset = true }: { inset?: boolean }) {
  return <View accessible={false} style={[styles.divider, inset && styles.dividerInset]} />;
}

/** 회색 상자 — 회색 바탕 · 둥글기 16 · 안쪽 16 */
export function Box({ children, style, onPress, accessibilityLabel }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; accessibilityLabel?: string }) {
  if (!onPress) return <View style={[styles.box, style]}>{children}</View>;
  return <Pressable accessibilityRole="button" accessibilityLabel={accessibilityLabel} onPress={onPress}
    style={({ pressed }) => [styles.box, style, pressed && styles.boxPressed]}>{children}</Pressable>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ink: { color: COLORS.ink },
  pageTitle: { paddingHorizontal: GUTTER.screen, paddingVertical: SPACE.xl, gap: SPACE.s },
  pageDescription: { ...TYPE.supporting, color: COLORS.sub },
  listHeader: { flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.m, paddingHorizontal: GUTTER.screen, paddingTop: SPACE.xl, paddingBottom: SPACE.s },
  listHeaderTitle: { ...TYPE.action, color: COLORS.sub },
  listHeaderDescription: { fontSize: 13, lineHeight: 18, color: COLORS.sub, marginTop: SPACE.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, minHeight: 56, paddingHorizontal: GUTTER.screen, paddingVertical: SPACE.l },
  dense: { paddingVertical: SPACE.m },
  noInset: { paddingHorizontal: 0 },
  pressed: { backgroundColor: COLORS.fill },
  rowText: { flex: 1, gap: 2 },
  rowDescription: { ...TYPE.supporting, color: COLORS.sub },
  detail: { ...TYPE.supporting, color: COLORS.sub, flexShrink: 1, textAlign: 'right' },
  band: { height: SPACE.m, backgroundColor: COLORS.fill },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: COLORS.line },
  dividerInset: { marginLeft: GUTTER.screen },
  box: { backgroundColor: COLORS.fill, borderRadius: RADIUS.l, padding: SPACE.l },
  boxPressed: { opacity: 0.85 },
});
