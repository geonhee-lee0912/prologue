import { INQUIRY_KINDS, type InquiryKind, suspensionReasonText } from '@prologue/shared';
import { POLICY } from '@prologue/shared/policy';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../components/AppText';
import { Button, Header, Screen } from '../../components/ui';
import { heldInquiryPass, sendInquiry, type SendInquiryResult } from '../../lib/inquiry';
import { COLORS, RADIUS, SPACE, TYPE } from '../../theme/tokens';

const COPY: Record<InquiryKind, { title: string; placeholder: string }> = {
  service: { title: '무엇을 도와드릴까요?', placeholder: '예: 연결권이 어떻게 쓰였는지 궁금해요.' },
  explanation: { title: '어떤 소개가 궁금하세요?', placeholder: '예: 지난주에 받은 소개의 이유가 궁금해요.' },
  login: { title: '어디에서 막혔나요?', placeholder: '예: 가입한 카카오 계정을 더 쓸 수 없어요.' },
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
  const close = () => router.canGoBack() ? router.back() : router.replace(kind === 'account' || kind === 'login' ? '/a03-login?mode=login' : '/my/help');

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

  return <Screen edges={['top', 'bottom']}>
    <KeyboardAvoidingView style={styles.screen} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title={INQUIRY_KINDS[kind]} onBack={close} divider={false} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <Text accessibilityRole="header" style={styles.title}>{sent ? '문의를 보냈어요' : title}</Text>
        <Text style={styles.sub}>{sent ? '운영팀이 읽고, 적어 주신 이메일로 답해 드릴게요.' : '운영팀이 직접 읽고 이메일로 답해 드려요.'}</Text>
        {!sent && <>
          {suspension && <View style={styles.reason}>
            <Text style={styles.label}>정지 사유</Text>
            <Text style={styles.reasonText}>{suspensionReasonText(suspension.reason)}</Text>
            <Text style={[styles.hint, styles.reasonHint]}>다른 사람을 지키기 위해 자세한 내용은 알려 드리지 않아요.</Text>
          </View>}
          <View style={styles.field}>
            <Text style={styles.label}>문의 내용</Text>
            <TextInput accessibilityLabel="문의 내용" value={body} onChangeText={setBody} multiline maxLength={POLICY.inquiry.maxChars} textAlignVertical="top"
              placeholder={placeholder} placeholderTextColor={COLORS.sub} style={[styles.input, styles.long]} />
            <View style={styles.under}>
              <Text style={styles.hint}>상대방의 이름이나 연락처는 적지 말아 주세요.</Text>
              <Text style={styles.count}>{body.length}/{POLICY.inquiry.maxChars}</Text>
            </View>
          </View>
          <View style={styles.field}>
            <Text style={styles.label}>답을 받을 이메일</Text>
            <TextInput accessibilityLabel="답을 받을 이메일" value={email} onChangeText={setEmail} maxLength={254} keyboardType="email-address"
              autoCapitalize="none" autoCorrect={false} autoComplete="email" textContentType="emailAddress"
              placeholder="name@example.com" placeholderTextColor={COLORS.sub} style={styles.input} />
            <Text style={[styles.hint, styles.emailHint]}>답을 보낼 때만 써요.</Text>
          </View>
        </>}
      </ScrollView>
      <View style={styles.footer}>
        {failure && <Text accessibilityLiveRegion="polite" style={styles.failure}>{failure}</Text>}
        <View style={styles.button}>
          {sent ? <Button label="확인" onPress={close} />
            : <Button label={sending ? '보내는 중' : '보내기'} disabled={!body.trim() || !email.trim() || sending} onPress={() => void submit()} />}
        </View>
      </View>
    </KeyboardAvoidingView>
  </Screen>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  body: { paddingHorizontal: SPACE.xl, paddingTop: SPACE.xl, paddingBottom: SPACE.xl },
  title: { ...TYPE.hero, color: COLORS.ink },
  sub: { ...TYPE.body, color: COLORS.sub, marginTop: SPACE.m },
  reason: { marginTop: SPACE.xl, paddingVertical: SPACE.xl, borderTopWidth: 1, borderBottomWidth: 1, borderColor: COLORS.line },
  reasonText: { ...TYPE.body, color: COLORS.ink },
  reasonHint: { marginTop: SPACE.xs },
  field: { marginTop: SPACE.xl },
  label: { ...TYPE.label, color: COLORS.ink, marginBottom: SPACE.s },
  input: { ...TYPE.body, borderRadius: RADIUS.chip, borderWidth: 1, borderColor: COLORS.line, padding: SPACE.m, color: COLORS.ink },
  long: { minHeight: 132 },
  under: { flexDirection: 'row', justifyContent: 'space-between', gap: SPACE.m, marginTop: SPACE.s },
  hint: { ...TYPE.supporting, color: COLORS.sub, flexShrink: 1 },
  emailHint: { marginTop: SPACE.s },
  count: { ...TYPE.caption, color: COLORS.sub },
  footer: { paddingHorizontal: SPACE.xl, paddingTop: SPACE.m, paddingBottom: SPACE.l, gap: SPACE.m },
  button: { flexDirection: 'row' },
  failure: { ...TYPE.supporting, color: COLORS.ink },
});
