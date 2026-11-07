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
  return <View style={s.block}>
    <ScrollView horizontal keyboardShouldPersistTaps="handled" contentContainerStyle={s.strip}>
      {photos.map((uri, index) => <View key={index} style={s.photo}>
        <Pressable accessibilityRole="button" accessibilityLabel={index ? '사진 ' + (index + 1) + ' 대표로 지정' : '대표 사진'}
          onPress={() => onChange([uri, ...photos.filter(item => item !== uri)])}>
          <Image source={{ uri }} style={s.image} />
          <Text style={s.badge}>{index === 0 ? '대표' : '대표로'}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={'사진 ' + (index + 1) + ' 삭제'} style={s.remove}
          onPress={() => onChange(photos.filter(item => item !== uri))}><Ionicons name="close" size={17} color={c.bg} /></Pressable>
      </View>)}
      <Pressable accessibilityRole="button" accessibilityLabel="사진 추가" onPress={pick} style={s.add}>
        <Ionicons name="camera-outline" size={25} color={c.sub} /><Text style={s.hint}>사진 추가</Text>
      </Pressable>
    </ScrollView>
    <Text style={s.hint}>지금 얼굴을 알아볼 수 있는 사진을 한 장 이상 올려주세요.</Text>
    {!!error && <Text accessibilityRole="alert" style={s.hint}>{error}</Text>}
  </View>;
}
const s = StyleSheet.create({
  block: { gap: SPACE.s }, strip: { gap: SPACE.s }, photo: { width: 96, height: 112 },
  image: { width: 96, height: 112, borderRadius: RADIUS.chip },
  add: { width: 96, height: 112, alignItems: 'center', justifyContent: 'center', gap: SPACE.xs, backgroundColor: c.fill, borderRadius: RADIUS.chip },
  hint: { ...TYPE.supporting, color: c.sub }, badge: { position: 'absolute', bottom: 6, left: 6, backgroundColor: c.ink, color: c.bg, ...TYPE.caption, paddingHorizontal: 6, borderRadius: 4 },
  remove: { position: 'absolute', right: 2, top: 2, backgroundColor: c.ink, padding: 4, borderRadius: 14 },
});
