import { Ionicons } from '@expo/vector-icons';
import { Alert, Linking, Pressable, View } from 'react-native';
import { Text } from './AppText';
import { COLORS, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';

export function MeetingPlace({ place, address, appearance = 'panel' }: { place: string; address?: string; appearance?: 'card' | 'panel' }) {
  const t = useTheme();
  const card = appearance === 'card';
  const foreground = card ? COLORS.ink : t.ink;
  const secondary = card ? COLORS.sub : t.sub;
  const openMap = () => Linking.openURL('https://map.naver.com/p/search/' + encodeURIComponent(place))
    .catch(() => Alert.alert('지도를 열 수 없어요', address));
  return <View style={[{ gap: 4, backgroundColor: t.fill, padding: 12, borderRadius: 10 },
    card && { backgroundColor: COLORS.bg, borderWidth: 1, borderColor: COLORS.line }]}>
    <Text style={[TYPE.label, { color: foreground }, card && { fontWeight: '700' }]}>{place}</Text>
    {!!address && <>
      <Text selectable style={[TYPE.supporting, { color: secondary }]}>{address}</Text>
      <Pressable accessibilityRole="link" onPress={openMap} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 40 }}>
        <Text style={[TYPE.action, { color: foreground }]}>네이버지도에서 보기</Text>
        <Ionicons name="open-outline" size={14} color={secondary} />
      </Pressable>
    </>}
  </View>;
}
