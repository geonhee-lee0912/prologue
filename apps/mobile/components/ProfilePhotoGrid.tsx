import { Ionicons } from '@expo/vector-icons';
import { useMemo, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector, GestureHandlerRootView } from 'react-native-gesture-handler';
import { profilePhotoLimit, reorderProfilePhotos } from '../domain/signup-profile';
import { COLORS as c, RADIUS, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';

type Props = { photos: string[]; onAdd: () => void; onEdit: (uri: string) => void; onChange: (photos: string[]) => void };
type Drag = { from: number; to: number; x: number; y: number };

export function ProfilePhotoGrid({ photos, onAdd, onEdit, onChange }: Props) {
  const [width, setWidth] = useState(0);
  const small = Math.max(0, (width - 2 * SPACE.s) / 3);
  const large = small * 2 + SPACE.s;
  // 큰 대표 사진 + 오른쪽 두 칸, 그 아래 세 칸 한 줄
  const height = large + SPACE.s + small;
  const [drag, setDrag] = useState<Drag | null>(null);
  const source = useRef(-1);
  const suppressTap = useRef(false);
  const pan = useMemo(() => {
    function slot(x: number, y: number) {
      if (x < 0 || y < 0 || x > width || y > height) return -1;
      if (y > large + SPACE.s / 2) return 3 + Math.min(2, Math.floor((x + SPACE.s / 2) / (small + SPACE.s)));
      if (x < large + SPACE.s / 2) return 0;
      return y < large / 2 ? 1 : 2;
    }
    return Gesture.Pan().enabled(photos.length > 1).minDistance(6).runOnJS(true)
      .onBegin(e => { source.current = slot(e.x, e.y); suppressTap.current = false; })
      .onUpdate(e => {
        const from = source.current;
        if (!photos[from]) return;
        suppressTap.current = true;
        setDrag({ from, to: Math.min(slot(e.x, e.y), photos.length - 1), x: e.x, y: e.y });
      })
      .onEnd((e, success) => {
        if (!success) return;
        const to = Math.min(slot(e.x, e.y), photos.length - 1);
        const next = reorderProfilePhotos(photos, source.current, to);
        if (next !== photos) onChange(next);
      })
      .onFinalize(() => { source.current = -1; setDrag(null); });
  }, [width, large, small, height, photos, onChange]);

  return <GestureHandlerRootView style={[s.root, { height, minHeight: height }]} onLayout={e => setWidth(e.nativeEvent.layout.width)}>
    <GestureDetector gesture={pan} touchAction={photos.length > 1 ? 'none' : 'auto'}>
      <View collapsable={false} style={{ height }}>
        {Array.from({ length: profilePhotoLimit }, (_, i) => {
          const uri = photos[i];
          const label = i === 0 ? '대표 사진' : `추가 사진 ${i}`;
          const size = i === 0 ? large : small;
          return <Pressable key={i} accessibilityRole="button" accessibilityLabel={label + (uri ? ' 편집' : ' 추가')}
            onPressIn={() => { suppressTap.current = false; }}
            onPress={() => { if (!suppressTap.current) { if (uri) onEdit(uri); else onAdd(); } }}
            style={[s.tile, { width: size, height: size, ...tilePosition(i, small, large) },
              drag?.from === i && s.lifted, drag?.to === i && s.target]}>
            {uri ? <>
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
              </View>
              {i === 0 && <Text style={s.badge}>대표</Text>}
            </> : <><Ionicons name="add" size={i === 0 ? 28 : 20} color={c.sub} />
              {i === 0 && <Text style={s.label}>대표 사진</Text>}</>}
          </Pressable>;
        })}
        {drag && <View pointerEvents="none" style={[s.ghost, { left: drag.x - 28, top: drag.y - 28 }]}>
          <Image source={{ uri: photos[drag.from] }} style={StyleSheet.absoluteFill} />
        </View>}
      </View>
    </GestureDetector>
  </GestureHandlerRootView>;
}

function tilePosition(i: number, small: number, large: number) {
  if (i === 0) return { left: 0, top: 0 };
  if (i < 3) return { left: large + SPACE.s, top: i === 2 ? small + SPACE.s : 0 };
  return { left: (i - 3) * (small + SPACE.s), top: large + SPACE.s };
}

const s = StyleSheet.create({
  root: { alignSelf: 'stretch', flexGrow: 0, flexShrink: 0 },
  tile: { position: 'absolute', overflow: 'hidden', backgroundColor: c.fill, borderRadius: RADIUS.chip,
    justifyContent: 'center', alignItems: 'center', gap: SPACE.xs },
  badge: { position: 'absolute', bottom: SPACE.s, left: SPACE.s, backgroundColor: c.ink, color: c.onInk,
    ...TYPE.caption, paddingHorizontal: SPACE.xs, paddingVertical: 2, borderRadius: RADIUS.tag },
  label: { ...TYPE.label, color: c.ink }, lifted: { opacity: 0.55 },
  target: { borderWidth: 2, borderColor: c.mark },
  ghost: { position: 'absolute', width: 56, height: 56, borderRadius: RADIUS.chip, overflow: 'hidden' },
});
