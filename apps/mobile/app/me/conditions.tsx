import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import {
  CONDITION_KINDS, CONDITIONS, FILTER_DISCLOSURE_NOTE, filterLevels, verifiedMonth, type ConditionKind,
} from '@prologue/shared';
import { Text } from '../../components/AppText';
import { SettingsPage, SettingsRow } from '../../components/SettingsList';
import { ShopCheckout } from '../../components/ShopCheckout';
import { Button, Chips, Switch, TextButton } from '../../components/ds';
import { checkStart } from '../../domain/conditions';
import { useAppStore } from '../../state/app-store';
import { COLORS, GUTTER, RADIUS, SPACE, TYPE } from '../../theme/tokens';

/**
 * 조건 정보 세 겹 — 인증(갈피가 안다) · 필터(후보를 거른다) · 공개(편지에 담긴다) (컨셉 v2 6장)
 * 필터와 공개는 인증한 뒤에 고를 수 있다. 실제 확인은 서버와 인증 업체가 하고, 미리보기에서는 결과를 골라 끝낸다
 */
export default function ConditionsScreen() {
  const router = useRouter();
  const back = () => router.canGoBack() ? router.back() : router.replace('/settings');
  return <SettingsPage title="조건 정보" back={back}>
    <View style={styles.intro}>
      <Text style={styles.copy}>인증한 조건은 갈피만 알아요. 원하면 소개 기준으로 쓰거나 편지에 담을 수 있어요.</Text>
      <Text style={styles.copy}>키·체형·종교·학력처럼 인증하지 않는 건 소개 기준이 아니라 갈피와의 대화에서 선호로 들어요.</Text>
    </View>
    <SettingsRow icon="person-circle-outline" label="본인·얼굴 인증 결과" onPress={() => router.push('/my/j03-verifications')} />
    {CONDITION_KINDS.map(kind => <ConditionCard key={kind} kind={kind} />)}
  </SettingsPage>;
}

function ConditionCard({ kind }: { kind: ConditionKind }) {
  const record = useAppStore(s => s.conditions[kind]);
  const verified = record?.verified;
  const condition = CONDITIONS[kind];
  return <View style={styles.card}>
    <View style={styles.cardHead}>
      <Text accessibilityRole="header" style={styles.title}>{condition.label}</Text>
      <Text style={[styles.status, verified && styles.done]}>
        {record?.checking ? '확인 중' : verified ? verifiedMonth(verified.at) : '인증 전'}
      </Text>
    </View>
    <Layer step="인증"><Verify kind={kind} /></Layer>
    <Layer step="상대 기준"><Filter kind={kind} /></Layer>
    <Layer step="편지에 담기"><Disclose kind={kind} /></Layer>
  </View>;
}

function Layer({ step, children }: { step: string; children: React.ReactNode }) {
  return <View style={styles.layer}>
    <Text style={styles.step}>{step}</Text>
    <View>{children}</View>
  </View>;
}

function Verify({ kind }: { kind: ConditionKind }) {
  const record = useAppStore(s => s.conditions[kind]);
  const how = useAppStore(s => checkStart(s.conditions, s.shopLedger, kind, new Date()));
  const start = useAppStore(s => s.startConditionCheck);
  const inTrial = useAppStore(s => s.galpiChatAccess === 'trial' && s.trialEndsAt !== null);
  const finish = useAppStore(s => s.finishMockConditionCheck);
  const [open, setOpen] = useState(false);
  const levels: readonly string[] = CONDITIONS[kind].levels;

  if (record?.checking) return <View style={styles.stack}>
    <Text style={styles.copy}>제출한 서류를 확인하고 있어요. 끝나면 갈피가 알려 드려요.</Text>
    {__DEV__ && <Chips options={levels.map(label => `모의 · ${label}`)} selected={[]}
      onSelect={option => finish(kind, levels.indexOf(option.slice('모의 · '.length)))} />}
  </View>;

  const verified = record?.verified;
  return <View style={styles.stack}>
    <Text style={styles.copy}>{verified ? levels[verified.level] : '아직 인증하지 않았어요.'}</Text>
    {!open ? <View style={styles.link}><TextButton variant="arrow" tone="ink" label={verified ? '다시 인증하기' : '인증하기'} onPress={() => setOpen(true)} /></View>
      : <View style={styles.confirm}>
      <Text style={styles.copy}>{FILTER_DISCLOSURE_NOTE}</Text>
      <Text style={styles.copy}>{how === 'membership' ? '멤버십에 포함돼 있어 따로 내지 않아요.'
        : how === 'fee' ? '결제해 둔 인증 1건을 써요. 확인을 시작하면 환불할 수 없어요.'
        : '멤버십이 아니면 확인에 드는 실제 비용을 건마다 내요.'}{how === 'needsFee' && inTrial ? ' 무료 체험에는 포함되지 않아요.' : ''}</Text>
      {how === 'needsFee' ? <>
        <ShopCheckout product="conditionCheck" onReturn={() => undefined} inline />
        <View style={styles.link}><TextButton label="닫기" onPress={() => setOpen(false)} /></View>
      </>
        : <View style={styles.row}>
          <Button kind="secondary" size={48} label="닫기" onPress={() => setOpen(false)} />
          <Button size={48} label="확인 시작" onPress={() => { if (start(kind)) setOpen(false); }} />
        </View>}
    </View>}
  </View>;
}

function Filter({ kind }: { kind: ConditionKind }) {
  const record = useAppStore(s => s.conditions[kind]);
  const set = useAppStore(s => s.setConditionFilter);
  if (!record?.verified) return <Text style={styles.copy}>내 {CONDITIONS[kind].label}을 인증하면 걸 수 있어요.{CONDITIONS[kind].levels.length > 1 ? ' 내 단계와 상관없이 원하는 기준을 고를 수 있어요.' : ''}</Text>;
  const options = [{ level: null, label: '걸지 않음' }, ...filterLevels(kind).map(l => ({ ...l, label: kind === 'employment' ? l.label + '인 분' : l.label + (l.label.endsWith('이상') ? '' : ' 이상') }))];
  return <View style={styles.stack}>
    <Chips options={options.map(o => o.label)} selected={options.find(o => (record.filter ?? null) === o.level)?.label ?? ''}
      onSelect={label => set(kind, options.find(o => o.label === label)!.level)} />
    {record.filter !== undefined && <Text style={styles.copy}>이 조건을 인증한 분만 소개돼요. 그만큼 소개가 늦어질 수 있어요.</Text>}
  </View>;
}

function Disclose({ kind }: { kind: ConditionKind }) {
  const record = useAppStore(s => s.conditions[kind]);
  const set = useAppStore(s => s.setConditionVisible);
  const verified = !!record?.verified;
  return <View style={styles.switchRow}>
    <Text style={[styles.copy, styles.flex]}>{verified
      ? record?.visible ? '소개 편지에 단계와 인증한 달이 담겨요.' : '편지에 담지 않아요. 갈피만 알아요.'
      : '인증하면 편지에 담을지 고를 수 있어요.'}</Text>
    <Switch accessibilityLabel={`${CONDITIONS[kind].label} 소개 편지에 담기`} disabled={!verified} value={!!record?.visible}
      onValueChange={value => set(kind, value)} />
  </View>;
}

const styles = StyleSheet.create({
  intro: { paddingHorizontal: GUTTER.screen, paddingTop: SPACE.l, paddingBottom: SPACE.s, gap: SPACE.xs },
  card: { marginHorizontal: GUTTER.screen, marginTop: SPACE.l, padding: SPACE.lx, borderRadius: RADIUS.l, backgroundColor: COLORS.fill, gap: SPACE.m },
  cardHead: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' },
  title: { ...TYPE.heading, color: COLORS.ink },
  status: { ...TYPE.supporting, color: COLORS.sub },
  done: { color: COLORS.mark },
  layer: { gap: SPACE.xs, paddingTop: SPACE.m, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.lineStrong },
  step: { ...TYPE.label, color: COLORS.ink },
  flex: { flex: 1, minWidth: 0 },
  stack: { gap: SPACE.s },
  copy: { ...TYPE.supporting, color: COLORS.sub },
  link: { minHeight: 44, justifyContent: 'center', alignItems: 'flex-start' },
  confirm: { gap: SPACE.s, padding: SPACE.l, borderRadius: RADIUS.m, backgroundColor: COLORS.bg },
  row: { flexDirection: 'row', gap: SPACE.s },
  switchRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, minHeight: 44 },
});
