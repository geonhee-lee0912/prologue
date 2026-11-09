import { Image } from 'expo-image';
import { useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Platform, Pressable, ScrollView, StyleSheet, View, useWindowDimensions } from 'react-native';
import { Text } from '../../components/AppText';
import { Button, Screen } from '../../components/ui';
import { TYPE, SPACE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';
import { useAppStore } from '../../state/app-store';

// Approved copy and artwork from the reviewed onboarding screens.
const PAGES = [
  {
    title: '프롤로그는 프로필을\n진열하지 않아요',
    body: '프롤로그에서는 소개받는 한 사람에게만\n내 프로필이 편지로 전해져요.',
    image: require('../../../../docs/previews/onboarding/intro-envelope.png'),
    imageLabel: '살짝 열린 봉투 속 크림색 편지 한 장',
  },
  {
    title: '소개팅을 주선하는\nAI 친구, 갈피예요',
    body: '어떤 사람과 있을 때 편한지,\n친구에게 말하듯 갈피에게 들려주세요.\n그 이야기를 바탕으로\n잘 맞을 만한 사람을 소개해요.',
    image: require('../../../../docs/previews/onboarding/intro-2.png'),
    imageLabel: '고개를 기울여 이야기를 듣는 갈피',
  },
  {
    title: '갈피가 나와 잘 맞을 만한 사람을\n편지로 소개해요',
    body: '편지에는 상대의 프로필과\n갈피가 두 사람을 소개하고 싶은 이유가 담겨요.\n서로 이야기해 보고 싶으면 대화가 시작돼요.',
    image: require('../../assets/onboarding/first-hello.png'),
    imageLabel: '코랄색 니트를 입은 사람이 손을 들자 맞은편 사람이 미소로 인사하는 모습',
  },
  {
    title: '만나고 나면, 어땠는지\n갈피에게 들려주세요',
    body: '편했던 순간도, 아쉬웠던 점도\n갈피에게만 이야기할 수 있어요.\n다음 소개에는 내가\n반영하고 싶은 점만 담아요.',
    image: require('../../assets/onboarding/after-the-meeting.png'),
    imageLabel: '코랄색 소매를 입은 사람이 머그잔 옆에서 휴대폰에 이야기를 적는 모습',
  },
] as const;

export default function A02Intro() {
  const router = useRouter();
  const t = useTheme();
  const { height } = useWindowDimensions();
  const scroll = useRef<ScrollView>(null);
  const pageRef = useRef(0);
  const [page, setPage] = useState(0);
  const [width, setWidth] = useState(0);
  const [reduceMotion, setReduceMotion] = useState(false);
  const last = page === PAGES.length - 1;
  const imageSize = height < 700 ? 120 : 152;

  useEffect(() => {
    let active = true;
    void AccessibilityInfo.isReduceMotionEnabled().then((value) => {
      if (active) setReduceMotion(value);
    }).catch(() => {});
    const subscription = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduceMotion);
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  useEffect(() => {
    if (width) scroll.current?.scrollTo({ x: pageRef.current * width, animated: false });
  }, [width]);

  // Touch and trackpads use the horizontal ScrollView. Mouse drags page the web preview too.
  useEffect(() => {
    if (Platform.OS !== 'web' || !width) return;
    const pager = scroll.current?.getScrollableNode();
    if (!(pager instanceof HTMLElement)) return;
    let origin: { x: number; y: number; id: number } | undefined;
    const begin = (event: PointerEvent) => {
      if (event.pointerType !== 'mouse' || event.button !== 0) return;
      event.preventDefault();
      pager.setPointerCapture(event.pointerId);
      origin = { x: event.clientX, y: event.clientY, id: event.pointerId };
    };
    const reset = () => { origin = undefined; };
    const finish = (event: PointerEvent) => {
      if (!origin || event.pointerId !== origin.id) return;
      const dx = event.clientX - origin.x;
      const dy = event.clientY - origin.y;
      reset();
      if (Math.abs(dx) < 40 || Math.abs(dx) <= Math.abs(dy)) return;
      const index = Math.max(0, Math.min(PAGES.length - 1, pageRef.current - Math.sign(dx)));
      scroll.current?.scrollTo({ x: index * width, animated: !reduceMotion });
    };
    pager.addEventListener('pointerdown', begin);
    pager.addEventListener('pointerup', finish);
    pager.addEventListener('lostpointercapture', reset);
    return () => {
      pager.removeEventListener('pointerdown', begin);
      pager.removeEventListener('pointerup', finish);
      pager.removeEventListener('lostpointercapture', reset);
    };
  }, [width, reduceMotion]);

  const start = () => {
    useAppStore.getState().setDraftSensitiveConsent({ chat: false, profileReligion: false });
    router.push({ pathname: '/a03-login', params: { mode: 'signup' } });
  };
  const next = () => {
    const index = Math.min(PAGES.length - 1, pageRef.current + 1);
    scroll.current?.scrollTo({ x: index * width, animated: !reduceMotion });
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.container} onLayout={(event) => setWidth(event.nativeEvent.layout.width)}>
        <View style={styles.header}>
          <Image
            source={require('../../assets/brand/prologue-wordmark-friendly.png')}
            accessibilityLabel="Prologue"
            contentFit="contain"
            style={styles.brand}
          />
          <Pressable
            accessibilityRole="button"
            onPress={() => router.push({ pathname: '/a03-login', params: { mode: 'login' } })}
            style={styles.login}
          >
            <Text style={[styles.loginText, { color: t.sub }]}>로그인</Text>
          </Pressable>
        </View>

        <ScrollView
          ref={scroll}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          style={styles.pager}
          contentContainerStyle={styles.pages}
          scrollEnabled={width > 0}
          scrollEventThrottle={16}
          onScroll={(event) => {
            if (!width) return;
            const index = Math.max(0, Math.min(PAGES.length - 1, Math.round(event.nativeEvent.contentOffset.x / width)));
            if (index === pageRef.current) return;
            pageRef.current = index;
            setPage(index);
          }}
        >
          {PAGES.map((item, index) => (
            <ScrollView
              key={item.title}
              style={[styles.slide, { width }]}
              contentContainerStyle={styles.page}
              showsVerticalScrollIndicator={false}
              accessibilityElementsHidden={index !== page}
              aria-hidden={index !== page}
              importantForAccessibility={index === page ? 'auto' : 'no-hide-descendants'}
            >
              <Image source={item.image} accessibilityLabel={item.imageLabel} contentFit="contain" style={{ width: imageSize, height: imageSize }} />
              <Text accessibilityRole="header" style={[styles.title, { color: t.ink }]}>{item.title}</Text>
              <Text style={[styles.body, { color: t.sub }]}>{item.body}</Text>
              <View
                accessible
                accessibilityRole="progressbar"
                accessibilityLabel="서비스 소개"
                aria-valuemin={1}
                aria-valuemax={PAGES.length}
                aria-valuenow={index + 1}
                aria-valuetext={`전체 ${PAGES.length}장 중 ${index + 1}번째`}
                style={styles.indicator}
              >
                {PAGES.map((step, stepIndex) => (
                  <View key={step.title} style={[styles.dot, stepIndex === index
                    ? { width: 20, backgroundColor: t.ink, borderColor: t.ink }
                    : { borderColor: t.sub }]} />
                ))}
              </View>
            </ScrollView>
          ))}
        </ScrollView>

        <View style={styles.footer}>
          <View style={styles.buttonRow}><Button label={last ? '시작하기' : '다음'} onPress={last ? start : next} /></View>
          <View style={styles.skipSlot}>
            {!last ? (
              <Pressable accessibilityRole="button" onPress={start} style={styles.skip}>
                <Text style={[styles.skipText, { color: t.sub }]}>건너뛰고 시작하기</Text>
              </Pressable>
            ) : null}
          </View>
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACE.xl, paddingTop: SPACE.s },
  brand: { width: 96, height: 26 },
  login: { minHeight: 44, justifyContent: 'center', paddingLeft: SPACE.m },
  loginText: TYPE.action,
  pager: { flex: 1 },
  pages: { flexGrow: 1 },
  slide: { flexGrow: 0, flexShrink: 0, height: '100%' },
  page: { flexGrow: 1, paddingHorizontal: SPACE.xl, paddingVertical: SPACE.m, alignItems: 'center', justifyContent: 'center' },
  title: { ...TYPE.hero, marginTop: SPACE.l, marginBottom: SPACE.m, textAlign: 'center', letterSpacing: -1 },
  body: { ...TYPE.body, textAlign: 'center', maxWidth: 350 },
  footer: { paddingHorizontal: SPACE.xl, paddingBottom: SPACE.s },
  indicator: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: SPACE.s, minHeight: 16, marginTop: SPACE.l },
  dot: { width: 8, height: 8, borderRadius: 4, borderWidth: 1 },
  buttonRow: { flexDirection: 'row' },
  skipSlot: { height: 44 },
  skip: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  skipText: TYPE.supporting,
});
