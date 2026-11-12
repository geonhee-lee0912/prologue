import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import type { PersonRow } from '../domain/chat-list';
import { SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';
import { Photo } from './Photo';

export function PersonChatRow({ row }: { row: PersonRow }) {
  const router = useRouter();
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/chat/${row.id}`)} style={styles.row}>
      <Photo uri={row.photoUri} name={row.name} height={46} width={46} rounded={17} />
      <View style={styles.flex}>
        <Text style={[styles.name, { color: t.ink }]}>{row.name} 님</Text>
        <Text numberOfLines={1} style={[styles.preview, { color: t.sub }]}>
          {row.preview}
        </Text>
      </View>
      {row.unreadCount > 0 ? (
        <Text style={[styles.badge, { backgroundColor: t.ink, color: t.onInk }]}>{row.unreadCount}</Text>
      ) : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, paddingHorizontal: SPACE.l, paddingVertical: SPACE.s },
  name: TYPE.label,
  preview: { ...TYPE.supporting, marginTop: 2 },
  badge: { ...TYPE.caption, borderRadius: 9, minWidth: 18, textAlign: 'center', paddingHorizontal: 5, paddingVertical: 1, overflow: 'hidden' },
});
