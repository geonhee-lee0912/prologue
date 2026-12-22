import { POLICY } from '@prologue/shared/policy';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { connectsFree } from '../../domain/actions';
import { gathering } from '../../domain/launch';
import { Choices } from '../../components/ProfileFields';
import { PriceRow, ShopCheckout } from '../../components/ShopCheckout';
import { Button, Header, Screen } from '../../components/ui';
import { useAppStore } from '../../state/app-store';
import { paidUntil, waitRewardDays, type ShopProduct } from '../../domain/shop';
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
  const trialEndsAt = useAppStore(s => s.trialEndsAt);
  const trialOpen = useAppStore(s => s.galpiChatAccess === 'trial' && s.trialEndsAt === null && !gathering(s));
  const beforeLaunch = useAppStore(s => gathering(s));
  const startTrial = useAppStore(s => s.startTrial);
  const owesTicket = useAppStore(s => !connectsFree(s, true, new Date()));
  const [product, setProduct] = useState<ShopProduct>('membership1');
  const goBack = () => router.canGoBack() ? router.back() : router.replace('/shop');
  const caps = POLICY.introduction.weeklyCapByPlan;
  const rows = [
    ['갈피와 자유 대화', '체험 기간에', '구독 기간 내내'],
    ['소개 편지', `주 최대 ${caps.free}통`, `주 최대 ${caps.member}통`],
    ['연결', '연결권 1장씩', '무료'],
  ];
  return (
    <Screen edges={['top', 'bottom']}>
      <Header title={membership ? '내 멤버십' : '멤버십'} onBack={goBack} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.section}>
          {membership && <Text style={[TYPE.action, { color: t.mark }]}>{membership.grace ? '갱신 결제 확인 필요' : '이용 중'}</Text>}
          <Text accessibilityRole="header" style={[TYPE.title, { color: t.ink }]}>{membership?.grace ? '갱신 결제가 아직 안 됐어요' : membership ? '갈피와 함께하는 중이에요' : '갈피와 대화를 이어가요'}</Text>
          <Text style={[TYPE.body, { color: t.sub }]}>{membership?.grace
            ? `${membership.graceUntil ? untilLabel(new Date(membership.graceUntil)) : '스토어가 정한 기간 안에'} 결제 수단을 확인하면 그대로 이어져요. 그동안에도 갈피와 계속 대화할 수 있어요.`
            : membership
            ? `이번 이용 기간은 ${untilLabel(paidUntil(membership))}예요.${waitRewardDays(membership) ? ` 기다림 보상 ${waitRewardDays(membership)}일이 들어 있어요.` : ''}`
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
            <Text style={[TYPE.supporting, { color: t.sub }]}>{membership.renews
              ? `모의 구독이 ${membership.months}개월마다 자동으로 갱신돼요.`
              : `${membership.months}개월만 이용해요. 기간이 끝나도 자동으로 결제되지 않아요.`}</Text>
            <View style={styles.actions}>
              <Button variant="secondary" label="내 연결권 보기" onPress={() => router.push('/shop/wallet')} />
              <Button variant="secondary" label={membership.renews ? '모의 자동 갱신 끄기' : '모의 자동 갱신 켜기'} onPress={() => setRenewal(!membership.renews)} />
            </View>
          </View>}
        </View>
        {!membership && <View>
          <View accessible accessibilityLabel="무료와 멤버십 비교" style={[styles.row, { backgroundColor: t.fill, borderRadius: RADIUS.chip }]}>
            <Text style={[styles.key, TYPE.action, { color: t.ink }]}>이용 혜택</Text>
            <Text style={[styles.cell, TYPE.action, { color: t.ink }]}>무료</Text>
            <Text style={[styles.cell, TYPE.action, { color: t.ink }]}>멤버십</Text>
          </View>
          {rows.map(([name, free, member]) => (
            <View key={name} accessible accessibilityLabel={`${name}. 무료: ${free}. 멤버십: ${member}.`} style={[styles.row, { borderBottomColor: t.line, borderBottomWidth: StyleSheet.hairlineWidth }]}>
              <Text style={[styles.key, TYPE.supporting, { color: t.ink }]}>{name}</Text>
              <Text style={[styles.cell, TYPE.supporting, { color: t.sub }]}>{free}</Text>
              <Text style={[styles.cell, TYPE.action, { color: t.ink }]}>{member}</Text>
            </View>
          ))}
          <Text style={[styles.note, TYPE.caption, { color: t.sub }]}>두 플랜 모두 잘 맞는 사람이 있을 때 한 분씩 소개해요. 편지를 열고 프로필 공개를 결정하는 건 무료예요.</Text>
        </View>}
        <View style={[styles.grace, { backgroundColor: t.fill }]}>
          <Text style={[TYPE.label, { color: t.ink }]}>기다리는 사람을 지키는 약속</Text>
          {[
            '서로 수락한 뒤 상대의 첫 메시지에 답하지 않거나 두 분 모두 첫인사를 하지 않으면, 구독 중이어도 다음 연결 한 번은 연결권이 필요해요.',
            '상대가 수락한 편지에 답하지 않거나, 대화하다 말없이 사라져도 같아요.',
            '정중히 넘기거나 대화를 끝내면 해당하지 않아요.',
            '이런 일이 90일 안에 두 번 있으면 멤버십과 관계없이 30일 동안 주 편지가 한 통 줄어요.',
          ].map(line => <Text key={line} style={[TYPE.supporting, { color: t.sub }]}>· {line}</Text>)}
          {owesTicket && <Text style={[TYPE.supporting, { color: t.ink }]}>지금은 다음 연결 한 번에 연결권이 필요해요. 구독을 새로 시작해도 그대로예요.</Text>}
        </View>
        {!membership && trialOpen && <View style={[styles.grace, { borderColor: t.line, borderWidth: 1 }]}>
          <Text style={[TYPE.label, { color: t.ink }]}>{POLICY.trial.days}일 무료 체험</Text>
          <Text style={[TYPE.supporting, { color: t.sub }]}>{POLICY.trial.days}일 동안 갈피와 자유롭게 대화하고 연결권 {POLICY.trial.tickets}장을 받아요. 원할 때 한 번 시작할 수 있고, 끝나도 자동으로 결제되지 않아요.</Text>
        </View>}
        {!membership && trialEndsAt !== null && trialEndsAt > Date.now() && <Text style={[TYPE.supporting, { color: t.sub }]}>무료 체험 중 · {untilLabel(new Date(trialEndsAt))}</Text>}
        {!membership && !beforeLaunch && <View style={styles.section}>
          <Text accessibilityRole="header" style={[TYPE.heading, { color: t.ink }]}>기간</Text>
          <Choices columns={2} options={['1개월', '3개월']} selected={product === 'membership3' ? '3개월' : '1개월'}
            onSelect={label => setProduct(label === '3개월' ? 'membership3' : 'membership1')} />
          <PriceRow />
          <Text style={[TYPE.caption, { color: t.sub }]}>자동 갱신은 꺼진 채로 시작해요. 원하면 구독한 뒤 켤 수 있어요.</Text>
        </View>}
      </ScrollView>
      {!membership && <ShopCheckout product={product} onReturn={goBack} secondary={trialOpen} />}
      {!membership && trialOpen && <View style={styles.trial}><Button label={`${POLICY.trial.days}일 무료로 시작하기`} onPress={startTrial} /></View>}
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
  trial: { paddingHorizontal: SPACE.l, paddingBottom: SPACE.m, flexDirection: 'row' },
});
