import { Ionicons } from '@expo/vector-icons';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { useState } from 'react';
import { Image, Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS as c, RADIUS, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';

export function ProfilePhotos({ photos, onChange }: { photos: string[]; onChange: (photos: string[]) => void }) {
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  async function pick(replace?: string) {
    setError('');
    try {
      const multiple = replace === undefined;
      const result = await launchImageLibraryAsync({
        mediaTypes: ['images'], allowsMultipleSelection: multiple, orderedSelection: multiple,
        selectionLimit: multiple ? 0 : 1, quality: 0.8,
      });
      if (result.canceled || !result.assets.length) return;
      const selected = result.assets.map(asset => asset.uri);
      // Replacing with an existing photo swaps the two slots and preserves the other images.
      const next = replace === undefined ? [...photos, ...selected] : photos.map(uri =>
        uri === replace ? selected[0] : uri === selected[0] ? replace : uri);
      onChange([...new Set(next)]);
      setEditing(null);
    } catch {
      setEditing(null);
      setError('사진을 열 수 없어요. 사진 접근 권한을 확인하고 다시 시도해 주세요.');
    }
  }
  const hasPhotos = photos.length > 0;
  return <View style={s.block}>
    {hasPhotos ? <View style={s.grid}>
      {photos.map((uri, index) => <View style={s.cell} key={uri}>
        <Pressable accessibilityRole="button" accessibilityLabel={index === 0 ? '대표 사진 편집' : `사진 ${index + 1} 편집`}
          onPress={() => setEditing(uri)} style={s.tile}>
          <Image source={{ uri }} resizeMode="cover" style={StyleSheet.absoluteFill} />
          {index === 0 && <Text style={s.badge}>대표</Text>}
        </Pressable>
      </View>)}
      <View style={s.cell}><Pressable accessibilityRole="button" accessibilityLabel="사진 더하기"
        onPress={() => pick()} style={s.tile}><Ionicons name="add" size={28} color={c.sub} /></Pressable></View>
    </View> : <Pressable accessibilityRole="button" accessibilityLabel="대표 사진 추가" onPress={() => pick()} style={[s.tile, s.empty]}>
      <Ionicons name="add" size={28} color={c.sub} /><Text style={s.label}>대표 사진</Text>
    </Pressable>}
    <Text style={s.hint}>{hasPhotos ? '등록한 사진은 소개 편지에 함께 담겨요.' : '한 장이면 충분해요.'}</Text>
    {!!error && <Text accessibilityRole="alert" style={s.hint}>{error}</Text>}
    <Modal visible={editing !== null} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
      <View style={s.overlay}>
        <Pressable accessibilityLabel="닫기" accessibilityRole="button" onPress={() => setEditing(null)} style={StyleSheet.absoluteFill} />
        {editing !== null && <SafeAreaView edges={['bottom']} style={s.sheet}>
          {editing !== photos[0] && <Pressable accessibilityRole="button" style={s.action} onPress={() => {
            onChange([editing, ...photos.filter(uri => uri !== editing)]); setEditing(null);
          }}><Text style={s.label}>대표로 지정</Text></Pressable>}
          <Pressable accessibilityRole="button" style={s.action} onPress={() => pick(editing)}><Text style={s.label}>사진 교체</Text></Pressable>
          <Pressable accessibilityRole="button" style={s.action} onPress={() => {
            onChange(photos.filter(uri => uri !== editing)); setEditing(null);
          }}><Text style={[s.label, { color: c.danger }]}>삭제</Text></Pressable>
          <Pressable accessibilityRole="button" style={s.action} onPress={() => setEditing(null)}><Text style={s.label}>취소</Text></Pressable>
        </SafeAreaView>}
      </View>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  block: { alignItems: 'center', gap: SPACE.s },
  grid: { flexDirection: 'row', flexWrap: 'wrap', alignSelf: 'stretch', marginHorizontal: -SPACE.xs },
  cell: { width: '33.3333%', padding: SPACE.xs },
  tile: { aspectRatio: 1, overflow: 'hidden', borderRadius: RADIUS.chip, alignItems: 'center',
    justifyContent: 'center', backgroundColor: c.fill, gap: SPACE.xs },
  empty: { width: 132 }, badge: { position: 'absolute', bottom: 6, left: 6, backgroundColor: c.ink,
    color: c.onInk, ...TYPE.caption, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4 },
  label: { ...TYPE.label, color: c.ink }, hint: { ...TYPE.supporting, color: c.sub, textAlign: 'center' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.32)', justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: c.bg,
    borderTopLeftRadius: RADIUS.card, borderTopRightRadius: RADIUS.card, padding: SPACE.m },
  action: { minHeight: 48, justifyContent: 'center', alignItems: 'center' },
});
