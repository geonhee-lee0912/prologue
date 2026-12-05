import { Ionicons } from '@expo/vector-icons';
import { POLICY } from '@prologue/shared/policy';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { ShopCheckout } from '../../components/ShopCheckout';
import { Button, Header, Screen } from '../../components/ui';
import { useAppStore } from '../../state/app-store';
import { paidUntil } from '../../domain/shop';
import { untilLabel } from '../../domain/time';
import { RADIUS, SPACE, TYPE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

export default function MembershipDetails() {
  const router = useRouter();
  const t = useTheme();
  const membership = useAppStore(s => s.shopLedger.membership);
  const resolveGrace = useAppStore(s => s.resolveShopGrace);
  const [managingGrace, setManagingGrace] = useState(false);
  const setRenewal = useAppStore(s => s.setShopRenewal);
  const goBack = () => router.canGoBack() ? router.back() : router.replace('/shop');
  const caps = POLICY.introduction.dailyCapByPlan;
  const rows = [
    ['갈피와 자유 대화', '체험 기간에', '구독 기간 내내'],
    ['다음 소개 받기', `하루 최대 ${caps.free}명`, `하루 최대 ${caps.member}명`],
    ['연결권', '개별 구매', '매달 포함'],
  ];
  return (
    <Screen edges={['top', 'bottom']}>
      <Header title={membership ? '내 멤버십' : '월 멤버십'} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.section}>
          {membership && <Text style={[TYPE.action, { color: t.mark }]}>{membership.grace ? '갱신 결제 유예 중' : '이용 중'}</Text>}
          <Text accessibilityRole="header" style={[TYPE.title, { color: t.ink }]}>{membership?.grace ? '결제 수단을 확인해 주세요' : membership ? '갈피와 함께하는 중이에요' : '갈피와 대화를 이어가요'}</Text>
          <Text style={[TYPE.body, { color: t.sub }]}>{membership?.grace
            ? '유예 기간에는 갈피와 계속 대화할 수 있어요. 이번 달 연결권은 갱신 결제가 완료되면 지급돼요.'
            : membership
            ? `이번 이용 기간은 ${untilLabel(paidUntil(membership))}예요.`
            : '지난 만남은 어땠는지, 다음엔 어떤 사람을 만나고 싶은지 갈피에게 들려주세요.'}</Text>
          {membership?.grace && <View style={styles.section}>
            {managingGrace ? <View style={[styles.grace, { backgroundColor: t.fill }]}>
              <Text style={[TYPE.label, { color: t.ink }]}>모의 스토어 응답</Text>
              <Text style={[TYPE.supporting, { color: t.sub }]}>결제 수단 확인 후 돌아왔을 때의 결과를 선택해 보세요.</Text>
              <View style={styles.actions}>
                <Button label="유예 종료" variant="secondary" onPress={() => { setManagingGrace(false); resolveGrace('ended'); }} />
                <Button label="갱신 승인" onPress={() => { setManagingGrace(false); resolveGrace('renewed'); }} />
              </View>
            </View> : <View style={styles.actions}><Button label="결제 수단 확인하기" onPress={() => setManagingGrace(true)} /></View>}
          </View>}
          {membership && !membership.grace && <View style={styles.section}>
            <Text style={[TYPE.supporting, { color: t.sub }]}>{membership.renews ? '모의 멤버십이 매달 갱신돼요.' : '다음 갱신은 없어요. 지급된 연결권은 각 만료일까지 쓸 수 있어요.'}</Text>
            <View style={styles.actions}>
              <Button variant="secondary" label="내 연결권 보기" onPress={() => router.push('/shop/wallet')} />
              <Button variant="secondary" label={membership.renews ? '모의 갱신 끄기' : '모의 갱신 켜기'} onPress={() => setRenewal(!membership.renews)} />
            </View>
          </View>}
        </View>
        <View>
          <View accessible accessibilityLabel="무료와 월 멤버십 비교" style={[styles.row, { backgroundColor: t.fill, borderRadius: RADIUS.chip }]}>
            <Text style={[styles.key, TYPE.action, { color: t.ink }]}>이용 혜택</Text>
            <Text style={[styles.cell, TYPE.action, { color: t.ink }]}>무료</Text>
            <Text style={[styles.cell, TYPE.action, { color: t.ink }]}>월 멤버십</Text>
          </View>
          {rows.map(([name, free, member]) => (
            <View key={name} accessible accessibilityLabel={`${name}. 무료: ${free}. 월 멤버십: ${member}.`} style={[styles.row, { borderBottomColor: t.line, borderBottomWidth: StyleSheet.hairlineWidth }]}>
              <Text style={[styles.key, TYPE.supporting, { color: t.ink }]}>{name}</Text>
              <Text style={[styles.cell, TYPE.supporting, { color: t.sub }]}>{free}</Text>
              <Text style={[styles.cell, TYPE.action, { color: t.ink }]}>{member}</Text>
            </View>
          ))}
          <Text style={[styles.note, TYPE.caption, { color: t.sub }]}>두 플랜 모두 잘 맞는 사람이 있을 때 한 분씩 소개해요. 편지를 열고 프로필 공개를 결정하는 건 무료예요.</Text>
        </View>
        <View style={styles.section}>
          <Text accessibilityRole="header" style={[TYPE.heading, { color: t.ink }]}>멤버십에 담긴 연결권</Text>
          <View style={[styles.tickets, { borderColor: t.line }]}>
            {([
              ['일반 연결권', `${POLICY.credit.membershipRegularTickets}장`, '대화를 수락할 때 내 몫 한 장을 예약해요.'],
              ['특별 연결권', `${POLICY.credit.membershipSpecialTickets}장`, '내가 이 연결권을 쓰면 상대는 연결권 없이 수락할 수 있어요.'],
            ] as const).map(([name, count, detail], i) => (
              <View key={name} style={[styles.ticket, i === 1 && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line }]}>
                <View style={styles.ticketTitle}>
                  <Ionicons name="ticket-outline" size={18} color={t.mark} />
                  <Text style={[TYPE.label, { color: t.ink, flex: 1 }]}>{name}</Text>
                  <Text style={[TYPE.label, { color: t.ink }]}>{count}</Text>
                </View>
                <Text style={[TYPE.supporting, { color: t.sub }]}>{detail}</Text>
              </View>
            ))}
          </View>
          <Text style={[TYPE.supporting, { color: t.sub }]}>남은 연결권은 한 달 이월돼요. 구독을 마쳐도 각 권의 만료일까지 쓸 수 있어요.</Text>
        </View>
      </ScrollView>
      {!membership && <ShopCheckout product="membership" onReturn={goBack} />}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: SPACE.l, paddingVertical: SPACE.xl, gap: SPACE.xl },
  section: { gap: SPACE.s },
  actions: { flexDirection: 'row', gap: SPACE.s },
  grace: { gap: SPACE.s, padding: SPACE.l, borderRadius: RADIUS.card },
  row: { flexDirection: 'row', alignItems: 'center', minHeight: 44, paddingHorizontal: SPACE.s, paddingVertical: SPACE.s },
  key: { flex: 1.15 },
  cell: { flex: 1, textAlign: 'center' },
  note: { marginTop: SPACE.s },
  tickets: { borderWidth: 1, borderRadius: RADIUS.card, paddingHorizontal: SPACE.l },
  ticket: { paddingVertical: SPACE.m, gap: SPACE.xs },
  ticketTitle: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
});
