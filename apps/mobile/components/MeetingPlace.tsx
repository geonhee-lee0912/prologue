import { Ionicons } from '@expo/vector-icons';
import { Linking, Pressable, View } from 'react-native';
import { alertDialog } from './ds';
import { Text } from './AppText';
import { COLORS, RADIUS, SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';

export function MeetingPlace({ place, address, appearance = 'panel' }: { place: string; address?: string; appearance?: 'card' | 'panel' }) {
  const t = useTheme();
  const card = appearance === 'card';
  const foreground = card ? COLORS.ink : t.ink;
  const secondary = card ? COLORS.sub : t.sub;
  const openMap = () => Linking.openURL('https://map.naver.com/p/search/' + encodeURIComponent(place))
    .catch(() => alertDialog('지도를 열 수 없어요', address));
  // 약속 카드 안에서는 입력칸처럼 보이는 상자 대신 위치 아이콘과 한 줄 (운영자 화면 검토 2026-12-11)
  if (card) return <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.xs }}>
    <Ionicons name="location-outline" size={16} color={secondary} style={{ marginTop: 2 }} />
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={[TYPE.label, { color: foreground }]}>{place}</Text>
      {!!address && <Text selectable style={[TYPE.supporting, { color: secondary }]}>{address}</Text>}
      {!!address && <Pressable accessibilityRole="link" onPress={openMap} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, minHeight: 40 }}>
        <Text style={[TYPE.action, { color: foreground }]}>네이버지도에서 보기</Text>
        <Ionicons name="open-outline" size={14} color={secondary} />
      </Pressable>}
    </View>
  </View>;
  return <View style={{ gap: SPACE.xs, backgroundColor: t.fill, padding: SPACE.l, borderRadius: RADIUS.m }}>
    <Text style={[TYPE.label, { color: foreground }]}>{place}</Text>
    {!!address && <>
      <Text selectable style={[TYPE.supporting, { color: secondary }]}>{address}</Text>
      <Pressable accessibilityRole="link" onPress={openMap} style={{ flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, minHeight: 40 }}>
        <Text style={[TYPE.action, { color: foreground }]}>네이버지도에서 보기</Text>
        <Ionicons name="open-outline" size={14} color={secondary} />
      </Pressable>
    </>}
  </View>;
}
