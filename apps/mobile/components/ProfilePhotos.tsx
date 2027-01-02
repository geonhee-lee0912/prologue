import { launchImageLibraryAsync } from 'expo-image-picker';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS as c, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';
import { ProfilePhotoGrid } from './ProfilePhotoGrid';
import { Button, ListRow, Sheet, TextButton } from './ds';
import { profilePhotoLimit, reorderProfilePhotos } from '../domain/signup-profile';

export function ProfilePhotos({ photos, onChange }: {
  photos: string[]; onChange: (photos: string[]) => void;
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
    {photos.length > profilePhotoLimit && <View>
      <Text style={s.hint}>기존 사진 중 프로필에 남길 {profilePhotoLimit}장을 골라 주세요.</Text>
      {photos.slice(profilePhotoLimit).map((uri, i) => <TextButton key={uri} tone="ink" label={`기존 사진 ${i + profilePhotoLimit + 1} 편집`} onPress={() => setEditing(uri)} />)}
    </View>}
    {!!error && <Text accessibilityRole="alert" style={s.hint}>{error}</Text>}
    <Sheet visible={editing !== null} onClose={() => setEditing(null)} scroll={false}
      footer={<Button kind="secondary" label="취소" onPress={() => setEditing(null)} />}>
      {editing !== null && <View>
        {editing !== photos[0] && <ListRow inset={false} title="대표로 지정" onPress={() => {
          onChange([editing, ...photos.filter(uri => uri !== editing)]); setEditing(null);
        }} />}
        {photos.indexOf(editing) > 1 && <ListRow inset={false} title="한 칸 앞으로" onPress={() => {
          const at = photos.indexOf(editing);
          onChange(reorderProfilePhotos(photos, at, at - 1)); setEditing(null);
        }} />}
        <ListRow inset={false} title="사진 교체" onPress={() => pick(editing)} />
        <ListRow inset={false} accessibilityLabel="삭제" title={<Text style={s.danger}>삭제</Text>} onPress={() => {
          onChange(photos.filter(uri => uri !== editing)); setEditing(null);
        }} />
      </View>}
    </Sheet>
  </View>;
}

const s = StyleSheet.create({
  block: { alignItems: 'center', gap: SPACE.s },
  hint: { ...TYPE.supporting, color: c.sub, textAlign: 'center' },
  danger: { ...TYPE.body, color: c.danger },
});
