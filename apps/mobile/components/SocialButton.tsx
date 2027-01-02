import { Image } from 'expo-image';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import type { SocialProvider } from '../lib/social-auth';
import { RADIUS, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';

/**
 * 제공사 버튼은 각 사 가이드의 색과 공식 그림을 그대로 쓴다 — 앱의 흰색·코랄 규칙의 예외 (출처: docs/previews/brand/asset-provenance.md).
 * Apple 로고 파일은 여백째 버튼 높이에 맞추고 자르지 않는다(바탕 네모만 뺐다)
 */
const SOCIAL_HEIGHT = 56;
/** Apple 로고 파일(31×44)을 버튼 높이에 맞춘 폭. 두 그림의 가운데를 이 폭에 맞춘다 */
const SOCIAL_ICON_WIDTH = SOCIAL_HEIGHT * 31 / 44;
const PROVIDERS = {
  kakao: { label: '카카오로 계속하기', icon: require('../assets/login/kakao-symbol.svg'), iconHeight: 18, background: '#FEE500', text: 'rgba(0,0,0,0.85)' },
  apple: { label: 'Apple로 계속하기', icon: require('../assets/login/apple-logo-white.svg'), iconHeight: SOCIAL_HEIGHT, background: '#000000', text: '#FFFFFF' },
} as const;

export function SocialButton({ provider, busy, onPress }: {
  provider: SocialProvider;
  busy: SocialProvider | 'identity' | null;
  onPress: (provider: SocialProvider) => void;
}) {
  const { label, icon, iconHeight, background, text } = PROVIDERS[provider];
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={busy !== null}
      onPress={() => onPress(provider)} style={[styles.social, { backgroundColor: background }]}>
      {busy === provider ? <ActivityIndicator color={text} accessibilityLabel="불러오는 중" /> : <>
        <View style={styles.socialIcon}><Image accessible={false} source={icon} contentFit="contain" style={{ width: SOCIAL_ICON_WIDTH, height: iconHeight }} /></View>
        <Text style={[styles.socialText, { color: text }]}>{label}</Text>
      </>}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  social: {
    height: SOCIAL_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'center',
    borderRadius: RADIUS.l, paddingHorizontal: SPACE.l,
  },
  socialIcon: { position: 'absolute', left: SPACE.s, top: 0, bottom: 0, justifyContent: 'center' },
  socialText: TYPE.primaryButton,
});
