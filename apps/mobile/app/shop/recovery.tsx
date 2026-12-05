import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { Button, Header, Screen } from '../../components/ui';
import { untilLabel } from '../../domain/time';
import { applyRecoveryAction, demoGrants, demoKey, type DemoOrder, type RecoveryAction } from '../../mock/billing-recovery';
import { RADIUS, SPACE, TYPE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

export default function DemoRecovery() {
  const t = useTheme();
  const router = useRouter();
  const [order, setOrder] = useState<DemoOrder | null>();
  const [issue, setIssue] = useState(false);
  const [busy, setBusy] = useState(false);
  const demo = __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined'
    && window.name === 'prologue-device-frame' && new URLSearchParams(window.location.search).get('preview') === 'isolated-billing-recovery';
  useEffect(() => {
    if (!demo) return;
    let active = true;
    const check = () => {
      void applyRecoveryAction('check', null).then(value => {
        if (active) { setIssue(false); setOrder(value); }
      }).catch(() => { if (active) setIssue(true); });
    };
    const storage = (event: StorageEvent) => { if (event.key === demoKey) check(); };
    const visible = () => { if (document.visibilityState === 'visible') check(); };
    check();
    window.addEventListener('focus', check);
    window.addEventListener('storage', storage);
    document.addEventListener('visibilitychange', visible);
    return () => {
      active = false;
      window.removeEventListener('focus', check);
      window.removeEventListener('storage', storage);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [demo]);
  async function act(action: RecoveryAction) {
    setBusy(true);
    try {
      setOrder(await applyRecoveryAction(action, order?.sequence ?? null));
      setIssue(false);
    } catch { setIssue(true); }
    finally { setBusy(false); }
  }
  const button = (label: string, action: RecoveryAction, secondary = false) =>
    <Button label={label} disabled={busy} variant={secondary ? 'secondary' : 'primary'} onPress={() => { void act(action); }} />;
  const phase = order?.phase;
  const grants = order ? demoGrants(order) : [];
  const checking = phase === 'approved' || phase === 'declined' || phase === 'voided';
  const title = !demo ? '미리보기 전용 화면이에요' : issue ? '구매 기록을 읽을 수 없어요' : order === undefined ? '결제 내역을 확인하고 있어요'
    : !order ? '결제 후 앱을 닫으면 어떻게 될까요?' : phase === 'paid' ? '멤버십 구매를 확인했어요'
    : phase === 'failed' ? '결제에 실패했어요' : phase === 'cancelled' ? '결제가 취소됐어요'
    : checking ? '스토어 응답이 도착했어요' : '구매 결과를 기다리고 있어요';
  return <Screen edges={['top', 'bottom']}>
    <Header title="구매 복구 미리보기" onBack={() => router.canGoBack() ? router.back() : router.replace('/shop')} />
    <ScrollView contentContainerStyle={styles.content}>
      <View style={[styles.icon, { backgroundColor: t.fill }]}><Ionicons name="receipt-outline" size={25} color={t.mark} /></View>
      <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={[TYPE.title, { color: t.ink }]}>{title}</Text>
      {demo && !issue && order !== undefined && <>
        <Text style={[TYPE.body, { color: t.sub }]}>{!order ? '이 기기에 모의 주문 한 건을 남겨요. 앱을 닫았다가 같은 미리보기를 다시 열어 결과를 확인할 수 있어요.'
          : phase === 'pending' ? '스토어 응답을 받기 전에는 새 주문을 만들지 않아요.'
          : checking ? '지금 확인하거나 화면을 닫고 다시 열어보세요. 원래 주문의 결과부터 확인해요.'
          : phase === 'paid' ? '같은 주문을 다시 확인해도 연결권은 한 번만 지급돼요.'
          : '지급된 연결권은 없어요. 새 주문으로 다시 시도할 수 있어요.'}</Text>
        {!order && <View style={styles.actions}>{button('모의 구매 시작', 'start')}</View>}
        {phase === 'pending' && <View style={[styles.panel, { backgroundColor: t.fill }]}>
          <Text style={[TYPE.label, { color: t.ink }]}>모의 스토어 응답</Text>
          <View style={styles.actions}>{button('승인 응답 보내기', 'approve')}</View>
          <View style={styles.actions}>{button('실패 응답', 'decline', true)}{button('취소 응답', 'void', true)}</View>
        </View>}
        {checking && <View style={styles.actions}>{button('결과 확인하기', 'check')}</View>}
        {(phase === 'failed' || phase === 'cancelled') && <View style={styles.actions}>{button('다시 모의 구매하기', 'start')}</View>}
        {order && phase === 'paid' && <View style={[styles.panel, { backgroundColor: t.fill }]}>
          <Text style={[TYPE.label, { color: t.ink }]}>이 주문에서 받은 연결권</Text>
          <View style={styles.balance}>
            <Text style={[TYPE.supporting, { color: t.sub }]}>일반 연결권</Text>
            <Text style={[TYPE.label, { color: t.ink }]}>{grants.filter(ticket => ticket.kind === 'regular').length}장</Text>
          </View>
          <View style={styles.balance}>
            <Text style={[TYPE.supporting, { color: t.sub }]}>특별 연결권</Text>
            <Text style={[TYPE.label, { color: t.ink }]}>{grants.filter(ticket => ticket.kind === 'special').length}장</Text>
          </View>
          <Text style={[TYPE.caption, { color: t.sub }]}>{untilLabel(new Date(grants[0].expiresAt))}</Text>
          <View style={styles.actions}>{button('새 모의 주문으로 다시 보기', 'reset', true)}</View>
        </View>}
        <Text style={[TYPE.caption, { color: t.sub }]}>이 화면의 주문과 연결권은 시연 전용이에요. 실제 결제 금액은 0원이에요.</Text>
      </>}
      {demo && issue && <View style={styles.actions}>{button('다시 확인', 'check', true)}</View>}
    </ScrollView>
  </Screen>;
}

const styles = StyleSheet.create({
  content: { padding: SPACE.xl, gap: SPACE.m },
  icon: { width: 48, height: 48, borderRadius: 14, alignItems: 'center', justifyContent: 'center', marginBottom: SPACE.s },
  panel: { padding: SPACE.l, gap: SPACE.m, borderRadius: RADIUS.card },
  balance: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  actions: { flexDirection: 'row', gap: SPACE.s },
});
