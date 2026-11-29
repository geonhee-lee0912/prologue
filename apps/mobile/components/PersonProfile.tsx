import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useRef, useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';

type Props = {
  name: string;
  photos: string[];
  introduction?: string;
  summary: string;
  facts: string[];
  onClose: () => void;
  actions?: ReactNode;
  children?: ReactNode;
};

function PhotoCover({ name, photos, width, height }: Pick<Props, 'name' | 'photos'> & { width: number; height: number }) {
  const t = useTheme();
  const pager = useRef<ScrollView>(null);
  const [index, setIndex] = useState(0);
  const multiple = photos.length > 1;
  return <View style={[s.cover, { height: photos.length ? height : Math.min(220, height), backgroundColor: t.fill }]}>
    {multiple ? <ScrollView horizontal pagingEnabled directionalLockEnabled ref={pager}
      showsHorizontalScrollIndicator={false} style={StyleSheet.absoluteFill} scrollEventThrottle={16}
      onScroll={({ nativeEvent }) => setIndex(Math.max(0, Math.min(photos.length - 1, Math.round(nativeEvent.contentOffset.x / width))))}>
      {photos.map((uri, i) => <Image key={i} source={{ uri }} contentFit="cover" style={{ width, height }}
        accessibilityLabel={name + (i === 0 ? ' 대표 사진' : ' 사진 ' + (i + 1))} />)}
    </ScrollView> : photos[0] ? <Image source={{ uri: photos[0] }} accessibilityLabel={name + ' 대표 사진'} contentFit="cover" style={StyleSheet.absoluteFill} />
      : <Ionicons name="person-outline" size={48} color={t.sub} />}
    {multiple && <View style={s.pager}>
      {([-1, 1] as const).map(step => {
        const target = index + step;
        const disabled = target < 0 || target >= photos.length;
        return <Pressable key={step} accessibilityRole="button" accessibilityLabel={step < 0 ? '이전 사진' : '다음 사진'}
          disabled={disabled} accessibilityState={{ disabled }} style={[s.arrow, disabled && { opacity: 0.35 }]}
          onPress={() => pager.current?.scrollTo({ x: width * target, animated: true })}>
          <Ionicons name={step < 0 ? 'chevron-back' : 'chevron-forward'} size={16} color="#fff" />
        </Pressable>;
      })}
      <View pointerEvents="none" style={s.count}><Text style={[TYPE.label, { color: '#fff' }]}>{index + 1} / {photos.length}</Text></View>
    </View>}
  </View>;
}

export function PersonProfile({ name, photos, introduction, summary, facts, onClose, actions, children }: Props) {
  const t = useTheme();
  const insets = useSafeAreaInsets();
  const { height, width } = useWindowDimensions();
  const coverHeight = Math.min(width * 1.12, height * 0.52);
  return (
    <SafeAreaView edges={['bottom']} style={[s.screen, { backgroundColor: t.bg }]}>
      <ScrollView>
        <PhotoCover key={name + ':' + width + ':' + photos.length} name={name} photos={photos} width={width} height={coverHeight} />
        <View style={s.content}>
          <Text accessibilityRole="header" style={[TYPE.hero, { color: t.ink }]}>{name}</Text>
          <Text style={[TYPE.supporting, { color: t.sub }]}>{summary}</Text>
          {!!introduction?.trim() && <Text style={[TYPE.body, s.intro, { color: t.ink }]}>{introduction.trim()}</Text>}
          {facts.length > 0 && <View style={[s.section, { borderColor: t.line }]}>
            <Text accessibilityRole="header" style={[TYPE.label, { color: t.ink }]}>기본 정보</Text>
            <View style={s.facts}>{facts.map((fact, i) => (
              <Text key={i} style={[TYPE.supporting, s.fact, { backgroundColor: t.fill, color: t.ink }]}>{fact}</Text>
            ))}</View>
          </View>}
          {children}
        </View>
      </ScrollView>
      <Pressable accessibilityLabel="닫기" accessibilityRole="button" onPress={onClose}
        style={[s.close, { top: insets.top + SPACE.xs }]}>
        <Ionicons name="chevron-back" size={23} color="#fff" />
      </Pressable>
      {actions}
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  screen: { flex: 1 },
  cover: { alignItems: 'center', justifyContent: 'center' },
  pager: { position: 'absolute', bottom: SPACE.m, right: SPACE.l, flexDirection: 'row', gap: 34, borderRadius: 24, backgroundColor: 'rgba(0,0,0,0.58)' },
  arrow: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  count: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center' },
  close: { position: 'absolute', left: SPACE.l, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(0,0,0,0.52)' },
  content: { padding: SPACE.xl, gap: SPACE.xs },
  intro: { marginTop: SPACE.m },
  section: { borderTopWidth: StyleSheet.hairlineWidth, marginTop: SPACE.l, paddingTop: SPACE.l, gap: SPACE.m },
  facts: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.s },
  fact: { borderRadius: 8, overflow: 'hidden', paddingVertical: SPACE.xs, paddingHorizontal: SPACE.s },
});
