import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/AppText';
import { BottomCTA, Box, Button, CheckCircle, FormField, ListHeader, ListRow, PageTitle, Result, TextField, alertDialog } from '../components/ds';
import { Header, Screen } from '../components/ui';
import { COLORS, GUTTER, SPACE, TYPE } from '../theme/tokens';
import { findSafetySubject } from '../domain/connection-safety';
import { roomActionFailureText } from '../domain/room-action';
import { ApiError, api } from '../lib/api';
import { authStorage } from '../lib/auth-storage';
import { reportRoomOn } from '../lib/rooms-sync';
import { findReportablePost } from '../mock/news-questions';
import { useAppStore } from '../state/app-store';

/**
 * H01 — 신고 화면 (FR-H01)
 *
 * 라우팅 파라미터:
 * - targetUserId (필수): 신고 대상 사용자 ID
 * - conversationId (선택): 대화방 컨텍스트
 * - messageId (선택): 특정 메시지 컨텍스트
 *
 * 정책:
 * - description 은 운영자 전용. 사용자에게 다시 보여주지 않는다.
 * - 신고 후 같은 화면을 다시 띄우지 않고 안내만 표시 후 뒤로 이동.
 */

const REPORT_TYPES: Array<{ value: string; label: string }> = [
  { value: 'rude_message', label: '무례하거나 모욕적인 표현' },
  { value: 'sexual_content', label: '성적 표현 / 부적절한 사진 요청' },
  { value: 'harassment', label: '괴롭힘 / 스토킹 / 위협' },
  { value: 'fake_information', label: '허위 정보 (사진/직업/나이 등)' },
  { value: 'in_relationship', label: '교제 중인 것으로 보임' },
  { value: 'scam_or_money_request', label: '금전 요구 / 사기 의심' },
  { value: 'external_contact_pressure', label: '외부 연락 강요' },
  { value: 'other', label: '기타' },
];

export default function ReportScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{
    targetUserId?: string;
    conversationId?: string;
    messageId?: string;
    previewRoom?: string;
    previewLetter?: string;
    from?: string;
    previewStep?: string;
    question?: string;
    answer?: string;
    comment?: string;
  }>();
  const targetUserId = params.targetUserId ?? '';
  const conversationId = params.conversationId;
  const roomId = params.previewRoom ?? conversationId;
  const partnerName = useAppStore(s => findSafetySubject(s, { roomId, letterId: params.previewLetter }, new Date())?.name);
  const recordReport = useAppStore(s => s.recordPreviewReport);
  const messageId = params.messageId;
  const newsReport = params.question !== undefined;
  const post = newsReport ? findReportablePost(params.question ?? '', params.answer ?? '', params.comment) : undefined;
  const postLabel = params.comment !== undefined ? '댓글' : '답변';
  // 서버 대화방 신고는 대화방(편지) 번호로 서버에 남긴다 — 상대는 서버가 찾는다 (사람과의 대화 설계 4장 11번)
  const serverRooms = useAppStore(s => s.serverRooms);
  const serverRoom = !!params.previewRoom && serverRooms && !newsReport;
  const preview = newsReport || (!!params.previewRoom && !serverRoom) || !!params.previewLetter;
  const reasons = newsReport ? [
    { value: 'abuse', label: '모욕·괴롭힘' },
    { value: 'sexual', label: '불쾌한 성적 표현' },
    { value: 'personal', label: '개인정보 노출' },
    { value: 'spam', label: '광고·스팸' },
    { value: 'other', label: '기타' },
  ] : REPORT_TYPES;

  const [reportType, setReportType] = useState<string | null>(null);
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [complete, setComplete] = useState(__DEV__ && !!params.previewRoom && params.previewStep === 'complete');
  const close = () => {
    if (params.from === 'safety' && router.canGoBack()) router.back();
    else if (newsReport && !router.canGoBack()) router.replace('/friends?section=news');
    else if (params.previewRoom) router.dismissTo({ pathname: '/chat/[id]', params: { id: params.previewRoom } });
    else if (router.canGoBack()) router.back();
    else router.replace('/friends');
  };

  const notify = (title: string, message: string) => { void alertDialog(title, message); };

  async function onSubmit() {
    if (serverRoom && params.previewRoom) {
      if (!reportType) { notify('선택 필요', '신고 사유를 선택해 주세요.'); return; }
      setSubmitting(true);
      const result = await reportRoomOn(params.previewRoom, { reportType, ...(description.trim() ? { description: description.trim() } : {}) });
      setSubmitting(false);
      if (result !== 'ok') { notify('신고', roomActionFailureText('report', result)); return; }
      // 이 기기에도 접수를 남긴다 — 신고한 대화를 끝낼 때 갈피의 말이 가지 않는다는 안내에 쓴다
      recordReport(JSON.stringify(['room', params.previewRoom]));
      setDescription('');
      setComplete(true);
      return;
    }
    if (preview) {
      const subject = findSafetySubject(useAppStore.getState(), { roomId, letterId: params.previewLetter }, new Date());
      if (reportType && (newsReport ? post : subject)) {
        recordReport(JSON.stringify(newsReport ? ['news', params.question, params.answer, params.comment] :
          params.previewRoom ? ['room', params.previewRoom] : ['letter', params.previewLetter]));
        setDescription('');
        setComplete(true);
      }
      return;
    }
    if (!targetUserId) {
      notify('오류', '신고 대상이 지정되지 않았습니다.');
      return;
    }
    if (!reportType) {
      notify('선택 필요', '신고 사유를 선택해 주세요.');
      return;
    }
    const token = await authStorage.getAccessToken();
    if (!token) {
      router.replace('/a03-login');
      return;
    }
    setSubmitting(true);
    try {
      await api.createReport(token, {
        targetUserId,
        reportType,
        description: description.trim() || undefined,
        conversationId,
        messageId,
      });
      setComplete(true);
    } catch (e) {
      if (e instanceof ApiError) notify(`오류 (${e.code})`, e.message);
      else notify('오류', e instanceof Error ? e.message : String(e));
    } finally {
      setSubmitting(false);
    }
  }

  if (preview && !newsReport && !partnerName) return <Screen edges={['top']}>
    <Header title="신고" onBack={close} />
    <View style={styles.flex}><Result icon="lock-closed-outline" title="이 소개는 닫혔어요." /></View>
    <BottomCTA><Button label="돌아가기" onPress={close} /></BottomCTA>
  </Screen>;

  if (complete) return (
    <Screen edges={['top']}>
      <Header title="신고" onBack={close} />
      <View style={styles.flex}>
        <PageTitle title={preview ? '신고 완료 화면 예시예요' : '신고가 접수됐어요'}
          description={preview ? '미리보기에서는 실제 신고가 전송되지 않아요.' : '운영팀에서 내용을 검토할게요. 상대에게 신고자 정보는 공개되지 않아요.'} />
      </View>
      <BottomCTA><Button label={params.from === 'safety' ? '안전 관리로 돌아가기' : newsReport ? '질문으로 돌아가기' : params.previewRoom ? '대화방으로 돌아가기' : '확인'} onPress={close} /></BottomCTA>
    </Screen>
  );

  return (
    <Screen edges={['top']}>
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <Header title={newsReport ? postLabel + ' 신고' : '신고'} onBack={close} close />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
          {newsReport ? <Box style={styles.post}>
            <Text style={[TYPE.label, styles.ink]}>{'신고할 ' + postLabel}</Text>
            <Text style={[TYPE.body, styles.ink]}>{post?.text ?? '글을 찾을 수 없어요.'}</Text>
          </Box> : <Text style={styles.intro}>
            {partnerName ? `${partnerName} 님과의 대화에서 어떤 점이 불편하셨나요?` : '어떤 점이 불편하셨나요?'} 신고 내용은 운영팀에서만 확인합니다. 상대에게는 누가 신고했는지
            공유되지 않아요.
          </Text>}

          <ListHeader title="신고 사유" />
          <View accessibilityRole="radiogroup">
            {reasons.map(r => {
              const selected = reportType === r.value;
              return <ListRow key={r.value} title={r.label} onPress={() => setReportType(r.value)} accessibilityState={{ checked: selected }}
                left={<CheckCircle checked={selected} />} />;
            })}
          </View>

          <View style={styles.field}>
            <FormField label="상세 설명 (선택)" help={<Text style={styles.count}>{description.length}/2000</Text>}>
              <TextField placeholder="상황을 자세히 적어주시면 검토에 도움이 됩니다." value={description} onChangeText={setDescription}
                multiline maxLength={2000} style={styles.long} />
            </FormField>
          </View>
        </ScrollView>
        <BottomCTA below={preview ? '미리보기에서는 실제 신고가 전송되지 않아요.' : '허위 신고가 반복되면 서비스 이용이 제한될 수 있어요.'}>
          <Button label={preview ? '완료 화면 미리보기' : '신고 접수'} loading={submitting}
            disabled={!reportType || (newsReport ? !post : preview && !partnerName)} onPress={() => void onSubmit()} />
        </BottomCTA>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  ink: { color: COLORS.ink },
  body: { paddingTop: SPACE.s, paddingBottom: SPACE.xl },
  post: { gap: SPACE.xs, marginHorizontal: GUTTER.screen },
  intro: { ...TYPE.supporting, color: COLORS.sub, paddingHorizontal: GUTTER.screen },
  field: { paddingHorizontal: GUTTER.screen, paddingTop: SPACE.xl },
  long: { minHeight: 120 },
  count: { ...TYPE.caption, color: COLORS.sub, textAlign: 'right' },
});
