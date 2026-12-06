import { launchImageLibraryAsync } from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { COLORS as c, RADIUS, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';
import { ProfilePhotoGrid } from './ProfilePhotoGrid';
import { profileSheetEdges } from './profile-sheet-insets';
import { profilePhotoLimit, reorderProfilePhotos } from '../domain/signup-profile';

export function ProfilePhotos({ photos, onChange, onPreview }: {
  photos: string[]; onChange: (photos: string[]) => void; onPreview: () => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState('');
  async function pick(replace?: string) {
    setError('');
    try {
      const remaining = replace === undefined ? profilePhotoLimit - photos.length : 1;
      if (remaining < 1) return;
      const multiple = remaining > 1;
      const result = await launchImageLibraryAsync({
        mediaTypes: ['images'], allowsMultipleSelection: multiple, orderedSelection: multiple,
        selectionLimit: remaining, quality: 0.8,
      });
      if (result.canceled || !result.assets.length) return;
      const selected = result.assets.map(asset => asset.uri);
      if (selected.length > remaining) {
        setError(`사진을 ${remaining}장까지 골라 주세요.`);
        return;
      }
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
  return <View style={s.block}>
    <ProfilePhotoGrid photos={photos} onChange={onChange} onEdit={setEditing} onAdd={() => pick()} />
    <View style={s.privacy}>
      <Text style={s.hint}>대표 사진은 첫 편지의 사진 우표로 보여요.</Text>
      {!!photos[0] && <Pressable accessibilityRole="button" accessibilityLabel="상대에게 보이는 모습" onPress={onPreview} style={s.preview}>
        <Text style={s.previewLabel}>상대에게 보이는 모습</Text>
        <Ionicons accessible={false} name="chevron-forward" color={c.ink} size={14} />
      </Pressable>}
    </View>
    {photos.length >= 2 && <Text style={s.hint}>끌어서 순서 변경</Text>}
    {photos.length > profilePhotoLimit && <View>
      <Text style={s.hint}>기존 사진 중 프로필에 남길 {profilePhotoLimit}장을 골라 주세요.</Text>
      {photos.slice(profilePhotoLimit).map((uri, i) => <Pressable key={uri} accessibilityRole="button"
        style={s.action} onPress={() => setEditing(uri)}><Text>기존 사진 {i + profilePhotoLimit + 1} 편집</Text></Pressable>)}
    </View>}
    {!!error && <Text accessibilityRole="alert" style={s.hint}>{error}</Text>}
    <Modal visible={editing !== null} transparent animationType="fade" onRequestClose={() => setEditing(null)}>
      <View style={s.overlay}>
        <Pressable accessibilityLabel="닫기" accessibilityRole="button" onPress={() => setEditing(null)} style={StyleSheet.absoluteFill} />
        {editing !== null && <SafeAreaView edges={profileSheetEdges} style={s.sheet}>
          {editing !== photos[0] && <Pressable accessibilityRole="button" style={s.action} onPress={() => {
            onChange([editing, ...photos.filter(uri => uri !== editing)]); setEditing(null);
          }}><Text style={s.label}>대표로 지정</Text></Pressable>}
          {photos.indexOf(editing) > 1 && <Pressable accessibilityRole="button" style={s.action} onPress={() => {
            const at = photos.indexOf(editing);
            onChange(reorderProfilePhotos(photos, at, at - 1)); setEditing(null);
          }}><Text style={s.label}>한 칸 앞으로</Text></Pressable>}
          <Pressable accessibilityRole="button" style={s.action} onPress={() => pick(editing)}><Text style={s.label}>사진 교체</Text></Pressable>
          <Pressable accessibilityRole="button" style={s.action} onPress={() => {
            onChange(photos.filter(uri => uri !== editing)); setEditing(null);
          }}><Text style={[s.label, { color: c.danger }]}>삭제</Text></Pressable>
          <Pressable accessibilityRole="button" style={[s.action, s.lastAction]} onPress={() => setEditing(null)}><Text style={s.label}>취소</Text></Pressable>
        </SafeAreaView>}
      </View>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  block: { alignItems: 'center', gap: SPACE.s },
  privacy: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', flexWrap: 'wrap', columnGap: SPACE.s },
  preview: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2 },
  previewLabel: { ...TYPE.action, color: c.ink },
  label: { ...TYPE.label, color: c.ink }, hint: { ...TYPE.supporting, color: c.sub, textAlign: 'center' },
  overlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.32)', justifyContent: 'flex-end' },
  sheet: { width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: c.bg,
    borderTopLeftRadius: RADIUS.card, borderTopRightRadius: RADIUS.card, paddingHorizontal: SPACE.l, paddingVertical: SPACE.s },
  action: { minHeight: 48, justifyContent: 'center', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line },
  lastAction: { borderBottomWidth: 0 },
});
