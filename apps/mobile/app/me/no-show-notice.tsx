import { CONDUCT_COPY } from '@prologue/shared';
import { POLICY } from '@prologue/shared/policy';
import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../components/AppText';
import { Button, Header, Screen } from '../../components/ui';
import { letterActionFailureText } from '../../domain/letter-action';
import { appealTooLate } from '../../domain/standing';
import { untilLabel } from '../../domain/time';
import { refreshServerLetters, sendNoShowAppealOn } from '../../lib/letters-sync';
import { useAppStore } from '../../state/app-store';
import { useNoShowView } from '../../state/use-standing';
import { RADIUS, SPACE, TYPE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

/**
 * 노쇼 알림과 소명 (컨셉 v2 4.4). 이야기가 있었다는 사실과 멈춤 예정만 알린다.
 * 누가·언제·몇 번인지는 보이지 않는다 (AGENTS.md 10.2 예외).
 */
export default function NoShowNotice() {
  const router = useRouter();
  const t = useTheme();
  const appeal = useAppStore(s => s.noShowAppeal);
  const decide = useAppStore(s => s.decideMockNoShowAppeal);
  const [draft, setDraft] = useState('');
  const serverLetters = useAppStore(s => s.serverLetters);
  const status = useNoShowView();
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string>();
  useFocusEffect(useCallback(() => { void refreshServerLetters(); }, []));
  // 보내지 못하면 쓴 글을 남기고 다시 누를 수 있게 한다
  const submit = async () => {
    if (sending) return;
    setSending(true);
    setFailure(undefined);
    const result = await sendNoShowAppealOn(draft.trim());
    setSending(false);
    if (result === 'ok') setDraft('');
    else setFailure(letterActionFailureText('appeal', result));
  };
  const goBack = () => router.canGoBack() ? router.back() : router.replace('/settings');
  const unchanged = '받은 편지와 지금 나누는 대화는 그대로예요.';

  return <Screen edges={['top', 'bottom']}>
    <Header title="만남에 관한 안내" onBack={goBack} />
    <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
      {status.kind === 'none' && <>
        <Text accessibilityRole="header" style={[TYPE.title, { color: t.ink }]}>지금은 안내할 일이 없어요</Text>
        {!serverLetters && appeal?.status === 'accepted' && <Text style={[TYPE.body, { color: t.sub }]}>보내 주신 사정을 확인했어요. 소개는 그대로 이어져요.</Text>}
      </>}
      {status.kind === 'accepted' && <>
        <Text accessibilityRole="header" style={[TYPE.title, { color: t.ink }]}>보내 주신 사정을 확인했어요</Text>
        <Text style={[TYPE.body, { color: t.sub }]}>소개는 그대로 이어져요.</Text>
      </>}
      {status.kind === 'notice' && <>
        <Text accessibilityRole="header" style={[TYPE.title, { color: t.ink }]}>만남에 나오지 않았다는 이야기가 있었어요</Text>
        <Text style={[TYPE.body, { color: t.sub }]}>
          기다리는 사람을 지키기 위해, 이대로면 {untilLabel(new Date(status.pauseFrom)).replace(/까지$/, '')}부터 {POLICY.conduct.noShowPauseDays}일 동안 새 소개를 멈춰요. {unchanged}
        </Text>
        <Text style={[TYPE.supporting, { color: t.sub }]}>누가, 언제 알렸는지는 알려 드리지 않아요. 알린 분에게도 이 안내는 보이지 않아요.</Text>
        {status.appealRejected ? <Text style={[TYPE.body, { color: t.ink }]}>보내 주신 사정을 사람이 읽었지만, 예정대로 멈추기로 했어요.</Text>
        : <View style={[styles.box, { backgroundColor: t.fill }]}>
          <Text style={[TYPE.label, { color: t.ink }]}>사정이 있었다면 알려 주세요</Text>
          <Text style={[TYPE.supporting, { color: t.sub }]}>{untilLabel(new Date(status.pauseFrom))} 한 번 보낼 수 있어요. 갈피가 아니라 사람이 직접 읽고 판단해요. 결과가 나올 때까지 소개는 멈추지 않아요.</Text>
          <Text style={[TYPE.supporting, { color: t.sub }]}>{CONDUCT_COPY.appealHint}</Text>
          <TextInput value={draft} onChangeText={setDraft} multiline maxLength={POLICY.conduct.noShowAppealMaxChars}
            accessibilityLabel="사정 적기" placeholder="예: 약속 날 갑자기 일이 생겨 미리 알리지 못했어요."
            placeholderTextColor={t.sub} style={[TYPE.body, styles.input, { color: t.ink, borderColor: t.line, backgroundColor: t.bg }]} />
          <Text style={[TYPE.caption, styles.count, { color: t.sub }]}>{draft.length}/{POLICY.conduct.noShowAppealMaxChars}</Text>
          <View style={styles.row}><Button label="사정 보내기" disabled={!draft.trim() || sending} onPress={() => void submit()} /></View>
          {failure && <Text style={[TYPE.supporting, { color: t.sub }]} accessibilityLiveRegion="polite">{failure}</Text>}
        </View>}
      </>}
      {status.kind === 'reviewing' && <>
        <Text accessibilityRole="header" style={[TYPE.title, { color: t.ink }]}>보내 주신 사정을 읽고 있어요</Text>
        <Text style={[TYPE.body, { color: t.sub }]}>사람이 직접 읽고 판단해요. 결과가 나올 때까지 소개는 멈추지 않아요. {unchanged}</Text>
        {__DEV__ && !serverLetters && <View style={[styles.box, { backgroundColor: t.fill }]}>
          <Text style={[TYPE.label, { color: t.ink }]}>모의 검토 결과</Text>
          <View style={styles.row}>
            <Button label="멈춤" variant="secondary" onPress={() => decide('rejected')} />
            <Button label="받아들임" onPress={() => decide('accepted')} />
          </View>
        </View>}
      </>}
      {status.kind === 'paused' && <>
        <Text accessibilityRole="header" style={[TYPE.title, { color: t.ink }]}>새 소개를 잠시 멈췄어요</Text>
        <Text style={[TYPE.body, { color: t.sub }]}>만남에 나오지 않았다는 이야기가 있어서 {untilLabel(new Date(status.until))} 새 소개를 멈춰요. {unchanged}</Text>
        <Text style={[TYPE.supporting, { color: t.sub }]}>약속에 못 가게 되면 미리 알려 주세요. 미리 알린 약속은 나오지 않은 것으로 세지 않아요.</Text>
      </>}
      {appealTooLate(status, draft) && <View style={[styles.box, { backgroundColor: t.fill }]}>
        <Text style={[TYPE.label, { color: t.ink }]} accessibilityLiveRegion="polite">사정을 보낼 수 있는 때가 지났어요.</Text>
        <Text selectable style={[TYPE.body, { color: t.sub }]}>{draft}</Text>
      </View>}
    </ScrollView>
  </Screen>;
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: SPACE.l, paddingVertical: SPACE.xl, gap: SPACE.m },
  box: { padding: SPACE.l, gap: SPACE.s, borderRadius: RADIUS.card, marginTop: SPACE.s },
  input: { minHeight: 120, borderWidth: 1, borderRadius: RADIUS.chip, padding: SPACE.m, textAlignVertical: 'top' },
  count: { alignSelf: 'flex-end' },
  row: { flexDirection: 'row', gap: SPACE.s },
});
