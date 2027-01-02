import { StyleSheet, View } from 'react-native';
import { useTheme } from '../theme/use-theme';
import { RADIUS, SPACE } from '../theme/tokens';
import { Text } from './AppText';

export function CountBadge({ count, compact = false }: { count: number; compact?: boolean }) {
  const t = useTheme();
  if (count <= 0) return null;
  return (
    <View style={[styles.badge, compact ? styles.small : styles.regular, { backgroundColor: t.mark }]}>
      <Text numberOfLines={1} style={[styles.number, compact ? styles.smallText : styles.regularText, { color: t.onMark }]}>
        {count > 99 ? '99+' : count}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: { alignItems: 'center', justifyContent: 'center', alignSelf: 'center', borderRadius: RADIUS.pill, flexShrink: 0 },
  small: { minWidth: 16, minHeight: 16, paddingHorizontal: 3 },
  regular: { minWidth: 20, minHeight: 20, paddingHorizontal: SPACE.xs },
  number: { fontWeight: '700', fontVariant: ['tabular-nums'], includeFontPadding: false },
  smallText: { fontSize: 11, lineHeight: 14 },
  regularText: { fontSize: 12, lineHeight: 16 },
});
