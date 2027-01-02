import { Ionicons } from '@expo/vector-icons';
import { POLICY } from '@prologue/shared/policy';
import { ScrollView, StyleSheet, View } from 'react-native';
import { COLORS, GUTTER, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';
import { BottomCTA, Button, PageTitle } from './ds';
import { Header, Screen } from './ui';

/**
 * 외부 본인인증 업체 화면으로 가기 전 안내.
 * 저장 범위는 서버 스키마와 같다 — 생년월일·성별과 휴대폰 번호 해시만 남기고 이름은 저장하지 않는다 (AGENTS.md 10.1, 운영자 2027-01-02)
 */
const POINTS = [
  { icon: 'person-outline', title: '왜 하나요', body: `만 ${POLICY.account.minAge}세 이상만 가입할 수 있어요. 휴대폰 번호 하나로 계정 하나만 만들 수 있어요.` },
  { icon: 'lock-closed-outline', title: '무엇을 남기나요', body: '이름은 확인에만 쓰고 저장하지 않아요. 생년월일은 만 나이를 계산하는 데만 쓰고, 다른 분께는 나이만 보여요. 휴대폰 번호는 알아볼 수 없게 바꿔 보관해요.' },
  { icon: 'arrow-forward-circle-outline', title: '그다음은요', body: '인증 업체 화면에서 확인을 마치면 프롤로그로 돌아와 기본 프로필을 적어요.' },
] as const;

export function IdentityIntro({ onBack, onStart }: { onBack: () => void; onStart: () => void }) {
  return (
    <Screen edges={['top']}>
      <View style={styles.screen}>
        <Header title="본인인증" onBack={onBack} />
        <ScrollView contentContainerStyle={styles.body}>
          <PageTitle size="hero" title={'본인인증으로\n성인인지 확인할게요'} />
          <View style={styles.points}>{POINTS.map(point => (
            <View key={point.title} style={styles.point}>
              <Ionicons name={point.icon} size={22} color={COLORS.ink} style={styles.icon} />
              <View style={styles.flex}>
                <Text style={styles.pointTitle}>{point.title}</Text>
                <Text style={styles.pointBody}>{point.body}</Text>
              </View>
            </View>
          ))}</View>
        </ScrollView>
        <BottomCTA><Button label="본인인증 하기" onPress={onStart} /></BottomCTA>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  body: { paddingBottom: SPACE.xl },
  points: { paddingHorizontal: GUTTER.screen, paddingTop: SPACE.s },
  point: { flexDirection: 'row', gap: SPACE.m, marginBottom: SPACE.xl },
  icon: { marginTop: 1 },
  flex: { flex: 1, minWidth: 0 },
  pointTitle: { ...TYPE.label, color: COLORS.ink },
  pointBody: { ...TYPE.supporting, color: COLORS.sub, marginTop: SPACE.xs },
});
