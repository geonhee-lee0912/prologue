import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { ShopCheckout } from '../../components/ShopCheckout';
import { Header, Screen } from '../../components/ui';
import { RADIUS, SPACE, TYPE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

export default function ConnectionTicketDetails() {
  const router = useRouter();
  const t = useTheme();
  const goBack = () => router.canGoBack() ? router.back() : router.replace('/shop');
  return (
    <Screen edges={['top', 'bottom']}>
      <Header title="연결권" onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text style={[TYPE.action, { color: t.mark }]}>단건 상품</Text>
        <Text accessibilityRole="header" style={[TYPE.title, { color: t.ink }]}>연결권 1장</Text>
        <Text style={[TYPE.body, { color: t.sub }]}>갈피의 편지를 읽고 상대와 대화를 시작하고 싶을 때 사용해요. 멤버십 중에는 연결권 없이 연결돼요.</Text>
        <View style={[styles.note, { backgroundColor: t.fill }]}>
          <Text style={[TYPE.label, { color: t.ink }]}>언제 쓰나요?</Text>
          <Text style={[TYPE.supporting, { color: t.sub }]}>편지를 읽고 대화를 수락할 때 한 장을 예약해요. 대화가 실제로 시작될 때만 쓰이고, 상대가 넘기거나 답하지 않으면 그대로 돌아와요.</Text>
        </View>
        <Text style={[TYPE.supporting, { color: t.sub }]}>산 연결권은 만료되지 않아요.</Text>
      </ScrollView>
      <ShopCheckout product="ticket" onReturn={goBack} />
    </Screen>
  );
}
const styles = StyleSheet.create({
  content: { paddingHorizontal: SPACE.l, paddingVertical: SPACE.xl, gap: SPACE.s },
  note: { marginVertical: SPACE.m, padding: SPACE.l, gap: SPACE.xs, borderRadius: RADIUS.card },
});
