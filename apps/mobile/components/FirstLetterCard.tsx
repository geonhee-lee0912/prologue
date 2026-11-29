import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from './AppText';
import { GalpiPostage } from './GalpiPostage';
import { COLORS, SPACE, TYPE } from '../theme/tokens';

export type LetterConcept = 'seal' | 'postcard' | 'book';

export function FirstLetterCard({ concept = 'postcard', style, profileOpen, onOpen }: {
  concept?: LetterConcept; style: StyleProp<ViewStyle>; profileOpen?: boolean; onOpen: () => void;
}) {
  const isBook = concept === 'book';
  const isPostcard = concept === 'postcard';
  const title = <Text style={[TYPE.heading, styles.title, isBook && styles.coverTitle]}>
    {isPostcard ? '소개해 드리고\n싶은 분이 있어요' : '소개해 드리고 싶은 분이 있어요'}
  </Text>;
  return (
    <Pressable accessibilityRole="button" accessibilityLabel="편지 열기" onPress={onOpen}
      style={({ pressed }) => [styles.card, style, pressed && styles.pressed]}>
      {concept === 'seal' && <Image accessible={false} source={require('../mock/letter-art/seal.svg')} contentFit="fill" style={styles.envelope} />}
      {isBook && <View style={styles.cover}>
        <Image accessible={false} source={require('../mock/letter-art/binding.svg')} contentFit="fill" style={StyleSheet.absoluteFill} />
        {title}
      </View>}
      <View style={[styles.body, isPostcard && styles.postcardBody]}>
        {isPostcard && <View style={styles.postcardHeading}>
          {title}
          <GalpiPostage compact />
        </View>}
        {concept === 'seal' && title}
        <Text style={[TYPE.supporting, styles.description]}>{profileOpen ? '두 분이 공개에 동의했어요. 편지에서 프로필을 볼 수 있어요.' : '편지를 열면 대표 사진과 소개 이유를 볼 수 있어요.'}</Text>
      </View>
      <View style={styles.open}>
        <Text style={[TYPE.action, styles.actionText]}>편지 열기</Text>
        <Ionicons name="arrow-forward" size={16} color={COLORS.ink} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: { flexShrink: 1, minWidth: 0, backgroundColor: COLORS.bg, overflow: 'hidden' },
  envelope: { width: '100%', height: 74 },
  body: { paddingHorizontal: SPACE.l, paddingVertical: SPACE.m, gap: SPACE.xs },
  title: { flexShrink: 1, color: COLORS.ink },
  description: { color: COLORS.sub },
  open: { marginHorizontal: SPACE.l, minHeight: 46, borderTopWidth: StyleSheet.hairlineWidth,
    borderColor: '#D9D9D9', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  pressed: { opacity: 0.6 },
  actionText: { color: COLORS.ink },
  postcardBody: { paddingTop: SPACE.m, gap: SPACE.s },
  postcardHeading: { minHeight: 70, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between', gap: SPACE.xs },
  cover: { justifyContent: 'center', alignItems: 'center', minHeight: 94, paddingHorizontal: 31, paddingVertical: 22 },
  coverTitle: { color: '#F7F3E8', textAlign: 'center' },
});
