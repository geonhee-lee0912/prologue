import { INQUIRY_KINDS, type InquiryKind, suspensionReasonText } from '@prologue/shared';
import { POLICY } from '@prologue/shared/policy';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { BottomCTA, Box, Button, FormField, PageTitle, TextField } from '../../components/ds';
import { Header, Screen } from '../../components/ui';
import { heldInquiryPass, sendInquiry, type SendInquiryResult } from '../../lib/inquiry';
import { COLORS, GUTTER, SPACE, TYPE } from '../../theme/tokens';

const COPY: Record<InquiryKind, { title: string; placeholder: string }> = {
  service: { title: '무엇을 도와드릴까요?', placeholder: '예: 연결권이 어떻게 쓰였는지 궁금해요.' },
  account: { title: '사정을 알려 주세요', placeholder: '예: 사실과 다른 점이 있어요.' },
};

const FAILURE: Record<Exclude<SendInquiryResult, 'ok'>, string> = {
  email: '이메일 주소를 확인해 주세요.',
  login: '로그인한 뒤 보낼 수 있어요.',
  expired: '시간이 지났어요. 다시 로그인한 뒤 보내 주세요.',
  limit: '오늘은 더 보낼 수 없어요. 내일 다시 보내 주세요.',
  failed: '보내지 못했어요. 잠시 뒤 다시 시도해 주세요.',
};

/** 문의 (운영자 결정 2026-12-27) — 쓴 글은 운영 도구에 모이고, 답은 적어 준 이메일로 사람이 보낸다 */
export default function Inquiry() {
  const router = useRouter();
  const params = useLocalSearchParams<{ kind?: string }>();
  const kind: InquiryKind = params.kind && Object.hasOwn(COPY, params.kind) ? params.kind as InquiryKind : 'service';
  const { title, placeholder } = COPY[kind];
  const suspension = kind === 'account' ? heldInquiryPass('account') : null;
  const [body, setBody] = useState('');
  const [email, setEmail] = useState('');
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string>();
  const [sent, setSent] = useState(false);
  const close = () => router.canGoBack() ? router.back() : router.replace(kind === 'account' ? '/a03-login?mode=login' : '/my/help');

  // 보내지 못하면 쓴 글을 남기고 다시 누를 수 있게 한다
  async function submit() {
    if (sending) return;
    setSending(true);
    setFailure(undefined);
    const result = await sendInquiry(kind, { body, email });
    setSending(false);
    if (result === 'ok') setSent(true);
    else setFailure(FAILURE[result]);
  }

  return <Screen edges={['top']}>
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title={INQUIRY_KINDS[kind]} onBack={close} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <PageTitle size="hero" title={sent ? '문의를 보냈어요' : title}
          description={sent ? '운영팀이 읽고, 적어 주신 이메일로 답해 드릴게요.' : '운영팀이 직접 읽고 이메일로 답해 드려요.'} />
        {!sent && <View style={styles.fields}>
          {suspension && <Box style={styles.reason}>
            <Text style={styles.label}>정지 사유</Text>
            <Text style={styles.reasonText}>{suspensionReasonText(suspension.reason)}</Text>
            <Text style={styles.hint}>다른 사람을 지키기 위해 자세한 내용은 알려 드리지 않아요.</Text>
          </Box>}
          <FormField label="문의 내용" help={<View style={styles.under}>
            <Text style={styles.hint}>상대방의 이름이나 연락처는 적지 말아 주세요.</Text>
            <Text style={styles.count}>{body.length}/{POLICY.inquiry.maxChars}</Text>
          </View>}>
            <TextField accessibilityLabel="문의 내용" value={body} onChangeText={setBody} multiline maxLength={POLICY.inquiry.maxChars}
              placeholder={placeholder} style={styles.long} />
          </FormField>
          <FormField label="답을 받을 이메일" help="답을 보낼 때만 써요.">
            <TextField accessibilityLabel="답을 받을 이메일" value={email} onChangeText={setEmail} maxLength={254} keyboardType="email-address"
              autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress" placeholder="name@example.com" />
          </FormField>
        </View>}
      </ScrollView>
      <BottomCTA above={failure ? <Text accessibilityLiveRegion="polite" style={styles.failure}>{failure}</Text> : undefined}>
        {sent ? <Button label="확인" onPress={close} />
          : <Button label="보내기" loading={sending} disabled={!body.trim() || !email.trim()} onPress={() => void submit()} />}
      </BottomCTA>
    </KeyboardAvoidingView>
  </Screen>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  body: { paddingBottom: SPACE.xl },
  fields: { paddingHorizontal: GUTTER.screen, gap: SPACE.xl },
  reason: { gap: SPACE.xs },
  reasonText: { ...TYPE.body, color: COLORS.ink },
  label: { ...TYPE.action, color: COLORS.ink },
  long: { minHeight: 132 },
  under: { flexDirection: 'row', justifyContent: 'space-between', gap: SPACE.m },
  hint: { fontSize: 13, lineHeight: 18, color: COLORS.sub, flexShrink: 1 },
  count: { ...TYPE.caption, color: COLORS.sub },
  failure: { ...TYPE.supporting, color: COLORS.danger, textAlign: 'center' },
});
