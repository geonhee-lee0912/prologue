import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { RADIUS, SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';
import { GalpiPostage } from './GalpiPostage';
import { GalpiText } from './ui';

export type IntroPostcardContent = {
  recipient: string; text: string; portraitUri?: string;
};
export type ReceivedIntroPostcard = IntroPostcardContent & { onCorrectTaste?: () => void };

/** footer: 서명 아래 얇은 선 뒤에 같은 엽서 안에 둔다 — 공개 대기 안내 (기획 초안 "공개 대기와 상대 편지") */
export function IntroPostcard({ recipient, text, portraitUri, footer }: IntroPostcardContent & { footer?: ReactNode }) {
  const t = useTheme();
  return (
    <View style={[styles.postcard, { backgroundColor: t.bg }]}>
      <View style={styles.paperBody}>
        <View style={styles.address}>
          <Text style={[TYPE.heading, styles.recipient, { color: t.ink }]}>{recipient.trim() ? recipient.trim() + ' 님께' : '받는 분께'}</Text>
          <GalpiPostage portraitUri={portraitUri} />
        </View>
        <View style={styles.paragraphs}>
          {text.trim().split(/\n\s*\n/).filter(Boolean).map((paragraph, i) =>
            <GalpiText key={i} style={styles.letterBody}>{paragraph}</GalpiText>)}
        </View>
        <Text style={[TYPE.action, styles.signature, { color: t.ink }]}>갈피 드림</Text>
        {footer && <View style={styles.footer}>{footer}</View>}
      </View>
    </View>
  );
}

export function LetterTasteLink({ onPress, corrected = false }: { onPress: () => void; corrected?: boolean }) {
  const t = useTheme();
  const label = corrected ? '저장한 내 취향 수정하기' : '갈피에게 내 취향 바로잡기';
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.tasteLink}>
    <Ionicons accessible={false} name={corrected ? 'checkmark-circle-outline' : 'chatbubble-ellipses-outline'} size={16} color={t.sub} />
    <Text style={[TYPE.action, { color: t.sub, flexShrink: 1 }]}>{label}</Text>
    <Ionicons accessible={false} name="chevron-forward" size={14} color={t.sub} />
  </Pressable>;
}

const styles = StyleSheet.create({
  postcard: { borderRadius: RADIUS.card, borderWidth: StyleSheet.hairlineWidth, borderColor: '#D7DED9', overflow: 'hidden' },
  paperBody: { paddingHorizontal: 22, paddingTop: 18, paddingBottom: 22 },
  address: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: SPACE.s,
    paddingBottom: SPACE.s, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#DBE1DC' },
  recipient: { flex: 1 },
  paragraphs: { marginTop: 20, gap: SPACE.l },
  letterBody: { lineHeight: 27 },
  signature: { marginTop: 22, textAlign: 'right' },
  footer: { marginTop: 22, paddingTop: SPACE.l, borderTopWidth: StyleSheet.hairlineWidth, borderColor: '#DBE1DC', gap: SPACE.xs },
  tasteLink: { alignSelf: 'flex-start', minHeight: 44, maxWidth: '100%', flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
});
