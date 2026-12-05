import { Image } from 'expo-image';
import { useRef, useState } from 'react';
import { FlatList, Platform, StyleSheet, View } from 'react-native';
import { TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';

export function LetterPhotoGallery({ photos, name }: { photos: string[]; name: string }) {
  const t = useTheme();
  const pager = useRef<FlatList<string>>(null);
  const mouseStart = useRef<{ x: number; y: number } | null>(null);
  const [width, setWidth] = useState(0);
  const [page, setPage] = useState(0);
  if (!photos.length) return null;

  const last = photos.length - 1;
  const current = Math.min(page, last);
  const goTo = (next: number) => {
    pager.current?.scrollToOffset({ offset: Math.max(0, Math.min(last, next)) * width, animated: true });
  };
  const position = `${current + 1} / ${photos.length}`;
  return <View style={[s.cover, { backgroundColor: t.fill }]} onLayout={e => setWidth(e.nativeEvent.layout.width)}
    accessible accessibilityRole={last > 0 ? 'adjustable' : 'image'}
    accessibilityLabel={name ? name + ' 님 사진' : '소개 사진'} accessibilityValue={last > 0
      ? { min: 1, max: photos.length, now: current + 1, text: position } : undefined}
    aria-valuemin={last > 0 ? 1 : undefined} aria-valuemax={last > 0 ? photos.length : undefined}
    aria-valuenow={last > 0 ? current + 1 : undefined} aria-valuetext={last > 0 ? position : undefined}
    {...(Platform.OS === 'web' && last > 0 ? {
      tabIndex: 0 as const,
      onKeyDown: (e: { key: string; preventDefault(): void }) => {
        if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
          e.preventDefault();
          goTo(current + (e.key === 'ArrowRight' ? 1 : -1));
        }
      },
    } : {})}
    accessibilityActions={last > 0 ? [{ name: 'increment', label: '다음 사진' }, { name: 'decrement', label: '이전 사진' }] : []}
    onAccessibilityAction={e => {
      if (e.nativeEvent.actionName === 'increment') goTo(current + 1);
      if (e.nativeEvent.actionName === 'decrement') goTo(current - 1);
    }}>
    {width > 0 && <FlatList key={width} ref={pager} horizontal pagingEnabled directionalLockEnabled
      data={photos} initialScrollIndex={current} keyExtractor={(_, i) => String(i)}
      showsHorizontalScrollIndicator={false} scrollEventThrottle={16}
      getItemLayout={(_, i) => ({ length: width, offset: width * i, index: i })}
      onScroll={e => setPage(Math.max(0, Math.min(last, Math.round(e.nativeEvent.contentOffset.x / width))))}
      onPointerDown={e => {
        if (Platform.OS === 'web' && e.nativeEvent.pointerType === 'mouse') {
          mouseStart.current = { x: e.nativeEvent.clientX, y: e.nativeEvent.clientY };
        }
      }}
      onPointerCancel={() => { mouseStart.current = null; }}
      onPointerUp={e => {
        const start = mouseStart.current;
        mouseStart.current = null;
        if (!start) return;
        const dx = e.nativeEvent.clientX - start.x;
        if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(e.nativeEvent.clientY - start.y)) goTo(current - Math.sign(dx));
      }}
      renderItem={({ item }) => <View pointerEvents="none" style={{ width, height: width * 0.75 }}>
        <Image source={{ uri: item }} contentFit="cover" style={StyleSheet.absoluteFill} />
      </View>} />}
    {last > 0 && <View pointerEvents="none" aria-hidden style={s.indicator}>
      {photos.length <= 6 ? photos.map((_, i) => <View key={i} style={[s.dot, current === i && s.active]} />)
        : <Text style={[TYPE.caption, s.counter]}>{position}</Text>}
    </View>}
  </View>;
}

const s = StyleSheet.create({
  cover: { width: '100%', aspectRatio: 4 / 3, borderRadius: 16, overflow: 'hidden' },
  indicator: { position: 'absolute', bottom: 12, alignSelf: 'center', flexDirection: 'row', gap: 4,
    alignItems: 'center', paddingHorizontal: 8, paddingVertical: 5, borderRadius: 12, backgroundColor: 'rgba(22,22,22,0.48)' },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.55)' },
  active: { width: 14, backgroundColor: '#fff' },
  counter: { color: '#fff', fontVariant: ['tabular-nums'] },
});
