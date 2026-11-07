import { Ionicons } from '@expo/vector-icons';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { COLORS as c, RADIUS, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';

export function ProfilePhotos({ photos, onChange }: { photos: string[]; onChange: (photos: string[]) => void }) {
  const [error, setError] = useState('');
  async function pick() {
    setError('');
    try {
      const result = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 0, quality: 0.8 });
      if (!result.canceled) onChange([...new Set([...photos, ...result.assets.map(asset => asset.uri)])]);
    } catch {
      setError('사진을 열 수 없어요. 사진 접근 권한을 확인하고 다시 시도해 주세요.');
    }
  }
  function photo(uri: string, index: number) {
    const main = index === 0;
    const content = <>
      <Image source={{ uri }} resizeMode="cover" style={[s.image, main ? s.main : s.small]} />
      <Text style={s.badge}>{main ? '대표' : '대표로'}</Text>
    </>;
    return <View key={uri}>
      {main ? <View accessible accessibilityLabel="대표 사진" accessibilityRole="image">{content}</View> :
        <Pressable accessibilityRole="button" accessibilityLabel={`사진 ${index + 1} 대표로 지정`}
          onPress={() => onChange([uri, ...photos.filter(item => item !== uri)])}>{content}</Pressable>}
      <Pressable accessibilityRole="button" accessibilityLabel={`사진 ${index + 1} 삭제`} hitSlop={6} style={s.remove}
        onPress={() => onChange(photos.filter(item => item !== uri))}><Ionicons name="close" size={17} color={c.bg} /></Pressable>
    </View>;
  }
  const hasPhoto = photos.length > 0;
  const label = hasPhoto ? '사진 더하기' : '대표 사진 추가';
  return <View style={s.block}>
    {hasPhoto && photo(photos[0], 0)}
    {photos.length > 1 && <ScrollView horizontal keyboardShouldPersistTaps="handled" style={s.gallery} contentContainerStyle={s.strip}>
      {photos.slice(1).map((uri, index) => photo(uri, index + 1))}
    </ScrollView>}
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={pick} style={[s.add, hasPhoto ? s.more : s.main]}>
      <Ionicons name={hasPhoto ? 'add' : 'camera-outline'} size={hasPhoto ? 18 : 30} color={c.sub} />
      <Text style={s.mainLabel}>{label}</Text>
    </Pressable>
    {!hasPhoto && <Text style={s.hint}>얼굴이 잘 보이는 내 사진을 한 장 골라주세요.</Text>}
    {!!error && <Text accessibilityRole="alert" style={s.hint}>{error}</Text>}
  </View>;
}
const s = StyleSheet.create({
  block: { alignItems: 'center', gap: SPACE.m, paddingVertical: SPACE.xl },
  gallery: { alignSelf: 'stretch', flexGrow: 0 }, strip: { flexGrow: 1, justifyContent: 'center', gap: SPACE.m },
  main: { width: 152, height: 152, borderRadius: RADIUS.card }, small: { width: 84, height: 84, borderRadius: RADIUS.chip },
  image: { backgroundColor: c.fill }, mainLabel: { ...TYPE.action, color: c.ink },
  add: { alignItems: 'center', justifyContent: 'center', gap: SPACE.s, backgroundColor: c.fill },
  more: { flexDirection: 'row', minHeight: 44, paddingHorizontal: SPACE.l, borderRadius: RADIUS.chip, gap: SPACE.xs },
  hint: { ...TYPE.supporting, color: c.sub }, badge: { position: 'absolute', bottom: 6, left: 6, backgroundColor: c.ink, color: c.bg, ...TYPE.caption, paddingHorizontal: 6, borderRadius: 4 },
  remove: { position: 'absolute', right: 2, top: 2, backgroundColor: c.ink, padding: 4, borderRadius: 14 },
});
