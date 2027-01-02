import { Feather, Ionicons } from '@expo/vector-icons';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { RADIUS, SHADOW, SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';

type Props = {
  label: string;
  title: string;
  action: string;
  onPress: () => void;
};

export function HomeGuideCard({ label, title, action, onPress }: Props) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${title}, ${action}`}
      onPress={onPress} style={({ pressed }) => [styles.card, { backgroundColor: pressed ? t.fill : t.bg, borderColor: t.line }]}>
      <View style={styles.labelRow}>
        <Ionicons name="bookmark" size={12} color={t.mark} />
        <Text style={[TYPE.caption, { color: t.sub }]}>{label}</Text>
      </View>
      <Text style={[TYPE.label, styles.title, { color: t.ink }]}>{title}</Text>
      <View style={styles.actionRow}>
        <Text style={[styles.actionText, { color: t.sub }]}>{action}</Text>
        <Feather name="arrow-right" size={13} color={t.sub} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexShrink: 0, zIndex: 1,
    marginHorizontal: SPACE.l, marginVertical: SPACE.s,
    paddingHorizontal: SPACE.l, paddingVertical: SPACE.m,
    borderRadius: RADIUS.card, borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select(SHADOW.card),
  },
  labelRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  title: { marginTop: SPACE.xs },
  actionRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, marginTop: SPACE.s },
  actionText: { ...TYPE.caption, fontWeight: '500' },
});
