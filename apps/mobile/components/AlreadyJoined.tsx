import { ScrollView, StyleSheet, View } from 'react-native';
import type { SocialProvider } from '../lib/social-auth';
import { GUTTER, SPACE } from '../theme/tokens';
import { PageTitle } from './ds';
import { SocialButton } from './SocialButton';
import { Header, Screen } from './ui';

/** 문구에 쓰는 이름 — 둘 다 받침이 없어 "로"가 붙는다 */
export const PROVIDER_NAME: Record<SocialProvider, string> = { kakao: '카카오', apple: 'Apple' };

/** 본인인증에서 이미 가입한 사람으로 확인됐을 때 — 그 자리에서 가입한 계정으로 이어 간다 (운영자 2026-12-27) */
export function AlreadyJoined({ provider, busy, onBack, onContinue }: {
  provider: SocialProvider;
  busy: SocialProvider | 'identity' | null;
  onBack: () => void;
  onContinue: (provider: SocialProvider) => void;
}) {
  const name = PROVIDER_NAME[provider];
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.screen}>
        <Header title="본인인증" onBack={onBack} />
        <ScrollView contentContainerStyle={styles.body}>
          <PageTitle size="hero" title={`이미 ${name}로 가입했어요`}
            description={`한 사람이 계정 하나만 쓸 수 있어요.\n가입할 때 쓴 ${name} 계정으로 이어서 들어가세요.`} />
        </ScrollView>
        <View style={styles.footer}>
          <SocialButton provider={provider} busy={busy} onPress={onContinue} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  body: { paddingBottom: SPACE.xl },
  footer: { gap: SPACE.s, paddingHorizontal: GUTTER.cta, paddingTop: SPACE.m, paddingBottom: SPACE.lx },
});
