import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { refundNotice } from '../domain/refund-notice';
import { gathering } from '../domain/launch';
import { membershipMonths, STORE_PRICE_PLACEHOLDER, type ShopProduct } from '../domain/shop';
import { useAppStore } from '../state/app-store';
import { RADIUS, SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';
import { profileSheetEdges } from './profile-sheet-insets';
import { Check } from './ProfileFields';
import { Button } from './ui';

export function ShopCheckout({ product, onReturn, secondary }: { product: ShopProduct; onReturn: () => void; secondary?: boolean }) {
  const theme = useTheme();
  const order = useAppStore(s => s.shopLedger.order);
  const open = useAppStore(s => s.beginShopCheckout);
  const finish = useAppStore(s => s.finishShopCheckout);
  const trialEnd = useAppStore(s => s.galpiChatAccess === 'trial' ? s.trialEndsAt : null);
  const beforeLaunch = useAppStore(s => gathering(s));

  const [checking, setChecking] = useState(false);
  // 조건 인증은 확인을 시작하면 철회할 수 없다는 것을 결제 전에 알리고 동의를 받는다 (컨셉 v2 5.7)
  const [agreed, setAgreed] = useState(false);
  // 구독은 1개월·3개월 중 무엇을 골랐든 진행 중인 구독 주문을 이어 보여 준다
  const mine = !!order && (order.product === product || (membershipMonths(product) !== null && membershipMonths(order.product) !== null));
  const months = membershipMonths(mine ? order.product : product);
  const member = months !== null;
  const conditionCheck = (mine ? order.product : product) === 'conditionCheck';
  const isReview = mine && order.status === 'review';
  const pending = mine && order.status === 'pending';
  const failed = mine && order.status === 'failed';
  const days = trialEnd ? Math.ceil((trialEnd - Date.now()) / 86_400_000) : 0;
  function resolve(outcome: 'paid' | 'cancelled' | 'failed') {
    if (!order || !finish(order.id, outcome)) return;
    setChecking(false);
    if (outcome !== 'failed') onReturn();
  }
  const close = () => pending ? setChecking(false) : resolve('cancelled');
  // 소개가 열리기 전에는 팔지 않는다 (컨셉 v2 8장, 운영자 결정 12-05)
  if (beforeLaunch && !order) return <View style={styles.footer}>
    <Text style={[TYPE.supporting, { color: theme.sub }]}>소개가 열리기 전에는 모든 기능이 무료예요. 소개가 열리면 구매할 수 있어요.</Text>
  </View>;
  return <View style={styles.footer}>
    {pending && <Text accessibilityLiveRegion="polite" style={[TYPE.supporting, { color: theme.sub }]}>결제를 확인하고 있어요. 확인되면 {member ? '바로 멤버십이 시작돼요' : conditionCheck ? '인증 1건이 들어와요' : '내 연결권에 한 장이 들어와요'}.</Text>}
    {failed && <Text accessibilityLiveRegion="polite" style={[TYPE.supporting, { color: theme.sub }]}>모의 결제에 실패했어요. 다시 시도할 수 있어요.</Text>}
    <View style={styles.actions}>
      <Button variant={secondary && !pending && !failed ? 'secondary' : 'primary'} disabled={!__DEV__ || (!mine && (order?.status === 'pending' || order?.status === 'review'))}
        label={!__DEV__ ? '판매 준비 중' : pending ? '결제 내역 확인' : failed ? '다시 모의 구매하기' : '모의 구매하기'}
        onPress={() => pending ? setChecking(true) : open(product)} />
    </View>
    {(isReview || (pending && checking)) && <Modal transparent animationType="slide" onRequestClose={close}>
      <View style={styles.overlay}>
        <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={close} />
        <SafeAreaView edges={profileSheetEdges} accessibilityViewIsModal style={[styles.sheet, { backgroundColor: theme.bg }]}>
          <View style={[styles.handle, { backgroundColor: theme.line }]} />
          <ScrollView contentContainerStyle={styles.body}>
            <Ionicons name={member ? 'chatbubbles-outline' : conditionCheck ? 'shield-checkmark-outline' : 'ticket-outline'} size={26} color={theme.mark} />
            {pending ? <>
              <Text accessibilityRole="header" style={[TYPE.title, { color: theme.ink }]}>모의 결제 결과 확인</Text>
              <Text style={[TYPE.body, { color: theme.sub }]}>이전 구매의 스토어 응답을 선택해 보세요.</Text>
              <View style={styles.actions}>
                <Button variant="secondary" label="실패 응답" onPress={() => resolve('failed')} />
                <Button label="승인 응답" onPress={() => resolve('paid')} />
              </View>
              <Pressable accessibilityRole="button" onPress={close} style={styles.wait}>
                <Text style={[TYPE.action, { color: theme.sub }]}>아직 확인 중</Text>
              </Pressable>
            </> : <>
              <Text accessibilityRole="header" style={[TYPE.title, { color: theme.ink }]}>{member ? `멤버십 ${months}개월` : conditionCheck ? '조건 인증 1건' : '연결권 1장'}</Text>
            <Text style={[TYPE.body, { color: theme.sub }]}>{member
              ? `오늘부터 ${months}개월 동안 갈피와 자유롭게 대화하고, 연결권 없이 연결해요. 자동 갱신은 꺼져 있어요.`
              : conditionCheck ? '재직·소득 중 하나를 인증해요. 확인에 드는 실제 비용만 받아요. 멤버십 중에는 결제 없이 인증할 수 있어요.'
              : '지금 내 연결권에 한 장을 추가해요. 산 연결권은 만료되지 않아요.'}</Text>
            <PriceRow />
            <Text style={[TYPE.supporting, { color: theme.sub }]}>미리보기용 구매예요. 실제 결제 금액은 0원이에요.</Text>
            {member && days > 0 && <Text style={[TYPE.supporting, { color: theme.ink }]}>무료 체험이 {days}일 남았어요. 지금 시작하면 남은 체험 기간은 멤버십에 더해지지 않아요.</Text>}
            {/* 결제 전에 환불 규칙과 계산을 미리 보인다 (컨셉 v2 5.7) */}
            <View accessible accessibilityLabel={`환불 규칙. ${refundNotice(order?.product ?? product).join(' ')}`} style={[styles.refund, { backgroundColor: theme.fill }]}>
              <Text style={[TYPE.label, { color: theme.ink }]}>환불 규칙</Text>
              {refundNotice(order?.product ?? product).map(line => <Text key={line} style={[TYPE.supporting, { color: theme.sub }]}>· {line}</Text>)}
            </View>
            {conditionCheck && <Check label="확인을 시작하면 환불할 수 없다는 것을 알았어요" value={agreed} onChange={setAgreed} />}
            <View style={styles.actions}>
              <Button label="취소" variant="secondary" onPress={() => resolve('cancelled')} />
              <Button label="모의 구매 확정" disabled={conditionCheck && !agreed} onPress={() => resolve('paid')} />
            </View>
            </>}
          </ScrollView>
        </SafeAreaView>
      </View>
    </Modal>}
  </View>;
}

/** 결제 금액 자리 — 스토어 연결 뒤 현지화 가격이 들어간다 */
export function PriceRow() {
  const theme = useTheme();
  return <View accessible style={[styles.price, { borderColor: theme.line }]}>
    <Text style={[TYPE.supporting, { color: theme.sub }]}>결제 금액</Text>
    <Text style={[TYPE.label, { color: theme.ink }]}>{STORE_PRICE_PLACEHOLDER}</Text>
  </View>;
}

const styles = StyleSheet.create({
  price: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingVertical: SPACE.s, borderTopWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth },
  footer: { paddingHorizontal: SPACE.l, paddingTop: SPACE.s, paddingBottom: SPACE.m, gap: SPACE.s },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.34)' },
  sheet: { alignSelf: 'center', width: '100%', maxWidth: 520, maxHeight: '90%', borderTopLeftRadius: 24, borderTopRightRadius: 24 },
  handle: { width: 34, height: 4, alignSelf: 'center', borderRadius: RADIUS.chip, marginTop: 10 },
  body: { padding: SPACE.xl, gap: SPACE.m },
  actions: { flexDirection: 'row', gap: SPACE.s },
  refund: { padding: SPACE.m, gap: SPACE.xs, borderRadius: RADIUS.card },
  wait: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
});
