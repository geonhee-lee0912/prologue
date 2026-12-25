import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { COLORS, RADIUS, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';

/** 화면을 가리지 않고 잠깐 알리는 말. 부모를 꽉 채운 화면 안에 두면 아래쪽에 뜬다 — 언제 없앨지는 부모가 정한다 */
export function Toast({ message }: { message: string }) {
  const { bottom } = useSafeAreaInsets();
  return <View pointerEvents="none" accessibilityRole="alert" accessibilityLiveRegion="polite" style={[styles.wrap, { bottom: bottom + SPACE.xl }]}>
    <View style={styles.toast}>
      <Ionicons name="alert-circle" size={18} color={COLORS.onInk} />
      <Text style={styles.text}>{message}</Text>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  wrap: { position: 'absolute', left: SPACE.l, right: SPACE.l, alignItems: 'center' },
  toast: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, maxWidth: 500, paddingVertical: SPACE.m, paddingHorizontal: SPACE.l,
    borderRadius: RADIUS.chip, backgroundColor: COLORS.ink },
  text: { ...TYPE.supporting, color: COLORS.onInk, flexShrink: 1 },
});
