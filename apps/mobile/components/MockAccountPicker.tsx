import { ScrollView, StyleSheet, View } from 'react-native';
import { TEST_ACCOUNT_COUNT, type SocialProvider } from '../lib/social-auth';
import { COLORS, GUTTER, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';
import { ListRow } from './ds';
import { Header, Screen } from './ui';

const PROVIDER_LABEL: Record<SocialProvider, string> = { kakao: '카카오', apple: 'Apple' };

/** 테스트 계정 고르기 (개발 빌드 전용) — 같은 번호는 늘 같은 계정이다 (가입 연결 설계 6.1) */
export function MockAccountPicker({ provider, onBack, onPick }: { provider: SocialProvider; onBack: () => void; onPick: (account: number) => void }) {
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.screen}>
        <Header title={`${PROVIDER_LABEL[provider]} 테스트 계정`} onBack={onBack} />
        <ScrollView contentContainerStyle={styles.body}>
          <Text style={styles.note}>개발용 화면이에요. 실제 {PROVIDER_LABEL[provider]} 로그인 대신 테스트 계정을 골라요.</Text>
          {Array.from({ length: TEST_ACCOUNT_COUNT }, (_, i) => i + 1).map(n => (
            <ListRow key={n} title={`테스트 계정 ${n}`} arrow onPress={() => onPick(n)} />
          ))}
        </ScrollView>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  body: { paddingTop: SPACE.s, paddingBottom: SPACE.xl },
  note: { ...TYPE.supporting, color: COLORS.sub, paddingHorizontal: GUTTER.screen, marginBottom: SPACE.s },
});
