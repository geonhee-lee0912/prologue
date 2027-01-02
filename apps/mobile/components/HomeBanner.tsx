import { useEffect, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { GUTTER, RADIUS, SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';

const banners = [
  { title: '한 사람에게만\n전해지는 소개 편지', background: '#FAF4EE',
    image: require('../../../docs/previews/onboarding/intro-envelope.png') },
  { title: '나를 알아가는\nAI 친구, 갈피', background: '#EFF4EE',
    image: require('../../../docs/previews/onboarding/intro-2.png') },
  { title: '만남 뒤의 이야기도\n갈피에게 들려주세요', background: '#F8EFED',
    image: require('../assets/onboarding/after-the-meeting.png') },
];
const slides = __DEV__ ? banners : banners.slice(0, 1);

export function HomeBanner() {
  const t = useTheme();
  const pager = useRef<ScrollView>(null);
  const current = useRef(0);
  const mouseStart = useRef<{ x: number; y: number } | null>(null);
  const [page, setPage] = useState(0);
  const [width, setWidth] = useState(0);

  useEffect(() => {
    if (width) pager.current?.scrollTo({ x: width * current.current, animated: false });
  }, [width]);

  function goTo(index: number) {
    pager.current?.scrollTo({ x: width * index, animated: true });
  }

  return <View style={styles.frame} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
    {width > 0 && <ScrollView horizontal pagingEnabled directionalLockEnabled ref={pager}
      showsHorizontalScrollIndicator={false} scrollEventThrottle={16}
      onPointerDown={event => {
        if (Platform.OS === 'web' && event.nativeEvent.pointerType === 'mouse') {
          mouseStart.current = { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY };
        }
      }}
      onPointerCancel={() => { mouseStart.current = null; }}
      onPointerUp={event => {
        const origin = mouseStart.current;
        mouseStart.current = null;
        if (!origin) return;
        const dx = event.nativeEvent.clientX - origin.x;
        const dy = event.nativeEvent.clientY - origin.y;
        if (Math.abs(dx) > 32 && Math.abs(dx) > Math.abs(dy)) {
          goTo(Math.max(0, Math.min(slides.length - 1, current.current - Math.sign(dx))));
        }
      }}
      onScroll={event => {
        const index = Math.max(0, Math.min(slides.length - 1, Math.round(event.nativeEvent.contentOffset.x / width)));
        current.current = index;
        setPage(index);
      }}>
      {slides.map((slide, index) => <View key={slide.title} aria-hidden={index !== page}
        importantForAccessibility={index === page ? 'auto' : 'no-hide-descendants'}
        style={[styles.slide, { width, backgroundColor: slide.background }]}>
        <Text style={[TYPE.label, styles.title, { color: t.ink }]}>{slide.title}</Text>
        <Image source={slide.image} accessible={false} contentFit="contain" style={styles.art} />
      </View>)}
    </ScrollView>}
    {slides.length > 1 && <Pressable accessibilityRole="button"
      accessibilityLabel={`배너 ${page + 1} / ${slides.length}, 다음 배너 보기`}
      onPress={() => goTo((page + 1) % slides.length)} hitSlop={6} style={styles.counter}>
      <Text style={[TYPE.caption, { color: t.sub }]}>{page + 1} / {slides.length}</Text>
    </Pressable>}
  </View>;
}

const styles = StyleSheet.create({
  frame: { height: 96, marginHorizontal: GUTTER.screen, borderRadius: RADIUS.l, overflow: 'hidden' },
  slide: { height: 96, flexDirection: 'row', alignItems: 'center', paddingLeft: 20, paddingRight: 39 },
  title: { flex: 1 },
  art: { width: '34%', height: 84 },
  counter: { position: 'absolute', right: 8, bottom: 6, paddingHorizontal: 7, paddingVertical: 1,
    borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.86)' },
});
