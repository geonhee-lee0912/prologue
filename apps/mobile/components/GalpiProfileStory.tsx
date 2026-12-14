import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { LetterProfile } from '../domain/types';
import { SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';
import { GalpiAvatar } from './GalpiAvatar';
import { IntroPostcard, LetterTasteLink, type ReceivedIntroPostcard } from './IntroPostcard';
import { profileSheetEdges } from './profile-sheet-insets';

/** style: 사람 대화방 첫 장처럼 다른 바탕 위에 둘 때 겉모양을 바꾼다 */
export function FirstLetterReader({ letter, style }: { letter: ReceivedIntroPostcard; style?: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const [open, setOpen] = useState(false);
  const resume = useRef(false);
  const sheetScroll = useRef<ScrollView>(null);
  const scrollY = useRef(0);
  useFocusEffect(useCallback(() => {
    if (resume.current) { setOpen(true); resume.current = false; }
  }, []));
  const close = () => setOpen(false);
  return <View style={[styles.disclosure, { borderColor: t.line }, style]}>
    <Pressable accessibilityRole="button" accessibilityLabel="내가 받은 첫 소개 편지"
      onPress={() => { scrollY.current = 0; setOpen(true); }} style={styles.toggle}>
      <Ionicons accessible={false} name="mail-outline" size={18} color={t.sub} />
      <Text style={[TYPE.action, styles.flex, { color: t.sub }]}>내가 받은 첫 소개 편지</Text>
      <Ionicons accessible={false} name="chevron-forward" size={16} color={t.sub} />
    </Pressable>
    {open && <Modal visible transparent animationType="slide" onRequestClose={close}>
      <View style={styles.overlay}>
        <Pressable accessible={false} importantForAccessibility="no" style={StyleSheet.absoluteFill} onPress={close} />
        <SafeAreaView accessibilityViewIsModal edges={profileSheetEdges} style={[styles.sheet, { backgroundColor: t.fill }]}>
          <View style={[styles.sheetHeader, { backgroundColor: t.bg, borderColor: t.line }]}>
            <Text accessibilityRole="header" style={[TYPE.heading, styles.flex, { color: t.ink }]}>첫 소개 편지</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="첫 소개 편지 닫기" onPress={close} style={styles.close}>
              <Ionicons accessible={false} name="close" size={22} color={t.ink} />
            </Pressable>
          </View>
          <ScrollView ref={sheetScroll} style={styles.flex} contentContainerStyle={styles.sheetBody}
            alwaysBounceVertical={false} scrollEventThrottle={16}
            onScroll={event => { scrollY.current = event.nativeEvent.contentOffset.y; }}
            onContentSizeChange={() => { if (scrollY.current > 0) sheetScroll.current?.scrollTo({ y: scrollY.current, animated: false }); }}>
            <IntroPostcard {...letter} />
            {letter.onCorrectTaste && <LetterTasteLink onPress={() => {
              resume.current = true;
              close();
              letter.onCorrectTaste?.();
            }} />}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>}
  </View>;
}

/** 긴 이야기는 두 줄만 보이고 "더 보기"로 펼친다 (운영자 화면 검토 2026-12-10) */
const FOLD_AFTER = 70;
function ValuePassage({ title, story }: { title: string; story: string }) {
  const t = useTheme();
  const long = story.length > FOLD_AFTER;
  const [open, setOpen] = useState(!long);
  return <View style={styles.passage}>
    <Text accessibilityRole="header" style={[TYPE.label, { color: t.ink }]}>{title}</Text>
    <Text numberOfLines={open ? undefined : 2} style={[TYPE.body, styles.paragraph, { color: t.ink }]}>{story}</Text>
    {long && <Pressable accessibilityRole="button" aria-expanded={open} accessibilityLabel={`${title} ${open ? '접기' : '더 보기'}`}
      onPress={() => setOpen(!open)} hitSlop={8} style={styles.more}>
      <Text style={[TYPE.action, { color: t.sub }]}>{open ? '접기' : '더 보기'}</Text>
    </Pressable>}
  </View>;
}

/** 인물에 관해 공개가 확인된 이야기와, 수신자에게 쓰인 소개 이유를 구분한다. */
export function GalpiProfileStory({ profile, firstLetter }: { profile: LetterProfile; firstLetter?: ReceivedIntroPostcard }) {
  const t = useTheme();
  const paragraphs = profile.approvedStoryParagraphs?.filter(p => p.trim()) ?? [];
  const values = profile.approvedValues ?? [];
  const hasStory = paragraphs.length > 0 || values.length > 0;
  const afterword = profile.why?.trim();
  const showAfterword = !!afterword && afterword !== firstLetter?.text.trim();
  if (!hasStory && !firstLetter && !showAfterword) return null;
  return <View style={[styles.story, { borderColor: t.fill }]}>
    {hasStory && <>
      <View style={styles.byline}>
        <GalpiAvatar size={38} />
        <View style={styles.flex}>
          <Text style={[TYPE.caption, { color: t.sub }]}>AI 친구 갈피</Text>
          <Text accessibilityRole="header" style={[TYPE.heading, { color: t.ink }]}>{profile.name} 님의 평소 모습</Text>
        </View>
      </View>
      {paragraphs.length > 0 && <View style={[styles.observation, { backgroundColor: t.fill }]}>
        {paragraphs.map((paragraph, index) => (
          <Text key={index} style={[TYPE.body, styles.paragraph, { color: t.ink }]}>{paragraph}</Text>
        ))}
      </View>}
      {values.length > 0 && <View style={styles.values}>
        <Text accessibilityRole="header" style={[TYPE.supporting, { color: t.sub }]}>관계에서 소중히 여기는 것</Text>
        {values.map(({ title, story }) => <ValuePassage key={title} title={title} story={story} />)}
      </View>}
    </>}
    {showAfterword && <View style={[styles.afterword, { borderColor: t.line }]}>
      <Text accessibilityRole="header" style={[TYPE.action, { color: t.sub }]}>{firstLetter ? '갈피가 덧붙인 말' : '갈피의 소개 이유'}</Text>
      <Text style={[TYPE.body, styles.paragraph, { color: t.ink }]}>{afterword}</Text>
    </View>}
    {firstLetter && <FirstLetterReader letter={firstLetter} />}
  </View>;
}

const styles = StyleSheet.create({
  story: { borderTopWidth: SPACE.s, marginHorizontal: -SPACE.l, paddingHorizontal: SPACE.xl,
    paddingTop: SPACE.xl, marginTop: SPACE.m, gap: SPACE.l },
  byline: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m },
  flex: { flex: 1 },
  observation: { paddingHorizontal: SPACE.l, paddingVertical: SPACE.m, borderRadius: 14, gap: SPACE.s },
  values: { marginTop: SPACE.s, gap: SPACE.l },
  passage: { gap: SPACE.xs },
  more: { alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center' },
  afterword: { borderTopWidth: StyleSheet.hairlineWidth, paddingTop: SPACE.l, gap: SPACE.s },
  disclosure: { borderTopWidth: StyleSheet.hairlineWidth },
  toggle: { minHeight: 48, flexDirection: 'row', gap: SPACE.s, alignItems: 'center', paddingVertical: SPACE.m },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.40)' },
  sheet: { width: '100%', maxWidth: 520, alignSelf: 'center', height: '88%',
    borderTopLeftRadius: SPACE.xl, borderTopRightRadius: SPACE.xl, overflow: 'hidden' },
  sheetHeader: { minHeight: 56, flexDirection: 'row', alignItems: 'center', paddingLeft: SPACE.xl,
    paddingRight: SPACE.m, borderBottomWidth: StyleSheet.hairlineWidth },
  close: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  sheetBody: { padding: SPACE.l, paddingBottom: SPACE.xl },
  paragraph: { lineHeight: 26 },
});
