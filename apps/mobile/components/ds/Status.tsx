/** 배지 · 빈 화면 · 불러오는 중 · 진행 표시 · 사진 자리 — docs/agent/design-system.md */
import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View, type DimensionValue, type StyleProp, type ViewStyle } from 'react-native';
import { COLORS, GUTTER, RADIUS, SPACE, TYPE } from '../../theme/tokens';
import { Text } from '../AppText';

type IconName = ComponentProps<typeof Ionicons>['name'];

/** 상태 배지 — 회색 · 코랄 약한 · 먹, 12 굵게, 둥글기 8 */
export function StatusBadge({ label, tone = 'grey' }: { label: string; tone?: 'grey' | 'mark' | 'ink' }) {
  const colors = { grey: [COLORS.fill, COLORS.sub], mark: [COLORS.markWeak, COLORS.onMarkWeak], ink: [COLORS.ink, COLORS.onInk] }[tone];
  return <View style={[styles.status, { backgroundColor: colors[0] }]}><Text style={[styles.statusText, { color: colors[1] }]}>{label}</Text></View>;
}

/** 새 소식 점 6 */
export function Dot() {
  return <View accessible={false} style={styles.dot} />;
}

/** 빈 화면·오류 화면 — 회색 원 아이콘 · 제목 · 설명 · 필요할 때만 버튼. 가운데 정렬 */
export function Result({ icon, title, description, action, style }: { icon?: IconName; title: string; description?: string; action?: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <View style={[styles.result, style]}>
    {icon && <View style={styles.resultIcon}><Ionicons accessible={false} name={icon} size={26} color={COLORS.placeholder} /></View>}
    <Text style={[TYPE.label, styles.center, { color: COLORS.ink }]}>{title}</Text>
    {!!description && <Text style={[TYPE.supporting, styles.center, { color: COLORS.sub }]}>{description}</Text>}
    {action && <View style={styles.resultAction}>{action}</View>}
  </View>;
}

/** 자리 표시 — 회색 막대(둥글기 6) */
export function Skeleton({ width = '100%', height = 14, radius = 6, style }: { width?: DimensionValue; height?: number; radius?: number; style?: StyleProp<ViewStyle> }) {
  return <View accessible={false} style={[{ width, height, borderRadius: radius, backgroundColor: COLORS.fill }, style]} />;
}

/** 목록 자리 표시 — 사진 원 + 두 줄 */
export function SkeletonRows({ count = 3 }: { count?: number }) {
  return <View accessibilityLabel="불러오는 중" accessibilityRole="progressbar">
    {Array.from({ length: count }, (_, i) => <View key={i} style={styles.skeletonRow}>
      <Skeleton width={40} height={40} radius={20} />
      <View style={styles.skeletonText}><Skeleton width="40%" /><Skeleton width="70%" height={12} /></View>
    </View>)}
  </View>;
}

/** 빙글 원 — 0.7초가 지나도 안 끝나면 보인다 */
export function Loader({ label, color = COLORS.ink, delay = 700, size = 'large' }: { label?: string; color?: string; delay?: number; size?: 'small' | 'large' }) {
  const [shown, setShown] = useState(delay === 0);
  useEffect(() => { if (delay === 0) return; const t = setTimeout(() => setShown(true), delay); return () => clearTimeout(t); }, [delay]);
  if (!shown) return null;
  return <ActivityIndicator size={size} color={color} accessibilityLabel={label} />;
}

/** 진행 막대 — 높이 4, 코랄 */
export function ProgressBar({ progress, label }: { progress: number; label?: string }) {
  const value = Math.max(0, Math.min(100, progress));
  return <View accessibilityRole="progressbar" accessibilityLabel={label} accessibilityValue={{ min: 0, max: 100, now: Math.round(value) }} style={styles.track}>
    <View style={[styles.bar, { width: `${value}%` }]} />
  </View>;
}

/** 사진이 없을 때의 자리 — 회색 원 + 사람 모양 */
export function AvatarPlaceholder({ size = 40 }: { size?: 40 | 72 | number }) {
  return <View accessible={false} style={[styles.avatar, { width: size, height: size, borderRadius: size / 2 }]}>
    <Ionicons name="person" size={size * 0.46} color={COLORS.placeholder} />
  </View>;
}

const styles = StyleSheet.create({
  center: { textAlign: 'center' },
  status: { alignSelf: 'flex-start', paddingHorizontal: SPACE.s, paddingVertical: 3, borderRadius: RADIUS.xs },
  statusText: { fontSize: 12, lineHeight: 18, fontWeight: '600' },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.mark },
  result: { alignItems: 'center', gap: SPACE.s, paddingHorizontal: GUTTER.screen, paddingVertical: 48 },
  resultIcon: { width: 56, height: 56, borderRadius: 28, backgroundColor: COLORS.fill, alignItems: 'center', justifyContent: 'center', marginBottom: SPACE.s },
  resultAction: { marginTop: SPACE.s },
  skeletonRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, paddingHorizontal: GUTTER.screen, paddingVertical: SPACE.m },
  skeletonText: { flex: 1, gap: SPACE.s },
  track: { height: 4, borderRadius: 2, backgroundColor: COLORS.line, overflow: 'hidden' },
  bar: { height: 4, borderRadius: 2, backgroundColor: COLORS.mark },
  avatar: { backgroundColor: COLORS.fill, alignItems: 'center', justifyContent: 'center', borderWidth: StyleSheet.hairlineWidth, borderColor: COLORS.line },
});
