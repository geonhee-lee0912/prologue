import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { ShopCheckout } from '../../components/ShopCheckout';
import { POLICY } from '@prologue/shared/policy';
import { Header, Screen } from '../../components/ui';
import { RADIUS, SPACE, TYPE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

export default function ConnectionTicketDetails() {
  const router = useRouter();
  const t = useTheme();
  const goBack = () => router.canGoBack() ? router.back() : router.replace('/shop');
  return (
    <Screen edges={['top', 'bottom']}>
      <Header title="일반 연결권" onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[TYPE.action, { color: t.mark }]}>단건 상품</Text>
        <Text accessibilityRole="header" style={[TYPE.title, { color: t.ink }]}>일반 연결권 1장</Text>
        <Text style={[TYPE.body, { color: t.sub }]}>갈피의 편지를 읽고 상대와 대화를 시작하고 싶을 때 사용해요. 멤버십 없이도 이용할 수 있어요.</Text>
        <View style={[styles.note, { backgroundColor: t.fill }]}>
          <Text style={[TYPE.label, { color: t.ink }]}>언제 쓰나요?</Text>
          <Text style={[TYPE.supporting, { color: t.sub }]}>편지를 읽고 대화를 수락할 때 내 몫 한 장을 예약해요. 상대가 소개를 넘기면 원래 만료일까지 다시 쓸 수 있어요.</Text>
        </View>
        <Text style={[TYPE.supporting, { color: t.sub }]}>사용 기한은 지급일부터 {POLICY.credit.expiryMonths}개월이에요. 정확한 만료일은 내 연결권에서 볼 수 있어요.</Text>
      </ScrollView>
      <ShopCheckout product="ticket" onReturn={goBack} />
    </Screen>
  );
}
const styles = StyleSheet.create({
  content: { paddingHorizontal: SPACE.l, paddingVertical: SPACE.xl, gap: SPACE.s },
  note: { marginVertical: SPACE.m, padding: SPACE.l, gap: SPACE.xs, borderRadius: RADIUS.card },
});
