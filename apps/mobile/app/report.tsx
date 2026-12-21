import { COLORS, TYPE } from '../theme/tokens';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { Text, TextInput } from '../components/AppText';
import { Button, Header, Screen } from '../components/ui';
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

  const notify = (title: string, message: string) => {
    if (Platform.OS === 'web') window.alert(`${title}\n\n${message}`);
    else Alert.alert(title, message);
  };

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

  if (preview && !newsReport && !partnerName) return <Screen edges={['top', 'bottom']}>
    <Header title="신고" onBack={close} /><View style={styles.receipt}><Text style={TYPE.heading}>이 소개는 닫혔어요.</Text>
      <Button label="돌아가기" onPress={close} /></View></Screen>;

  if (complete) return (
    <Screen edges={['top', 'bottom']}>
      <Header title="신고" onBack={close} />
      <View style={styles.receipt}>
        <Text accessibilityRole="header" style={TYPE.title}>{preview ? '신고 완료 화면 예시예요' : '신고가 접수됐어요'}</Text>
        <Text style={styles.intro}>{preview ? '미리보기에서는 실제 신고가 전송되지 않아요.' : '운영팀에서 내용을 검토할게요. 상대에게 신고자 정보는 공개되지 않아요.'}</Text>
      </View>
      <View style={styles.receiptAction}><Button label={params.from === 'safety' ? '안전 관리로 돌아가기' : newsReport ? '질문으로 돌아가기' : params.previewRoom ? '대화방으로 돌아가기' : '확인'} onPress={close} /></View>
    </Screen>
  );

  return (
    <KeyboardAvoidingView
      style={styles.container}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <View style={styles.header}>
        <Pressable onPress={close}>
          <Text style={styles.back}>‹ 취소</Text>
        </Pressable>
        <Text style={styles.headerTitle}>{newsReport ? postLabel + ' 신고' : '신고'}</Text>
        <View style={{ width: 60 }} />
      </View>

      <ScrollView contentContainerStyle={styles.body}>
        {newsReport ? <View style={styles.postPreview}>
          <Text style={TYPE.label}>{'신고할 ' + postLabel}</Text>
          <Text style={TYPE.body}>{post?.text ?? '글을 찾을 수 없어요.'}</Text>
        </View> : <Text style={styles.intro}>
          {partnerName ? `${partnerName} 님과의 대화에서 어떤 점이 불편하셨나요?` : '어떤 점이 불편하셨나요?'} 신고 내용은 운영팀에서만 확인합니다. 상대에게는 누가 신고했는지
          공유되지 않아요.
        </Text>}

        <Text style={styles.sectionTitle}>신고 사유</Text>
        <View style={styles.reasonList}>
          {reasons.map((r) => {
            const selected = reportType === r.value;
            return (
              <Pressable
                key={r.value}
                accessibilityRole="radio"
                accessibilityState={{ checked: selected }}
                style={[styles.reasonItem, selected && styles.reasonItemSelected]}
                onPress={() => setReportType(r.value)}
              >
                <View style={[styles.radio, selected && styles.radioSelected]} />
                <Text style={[styles.reasonText, selected && styles.reasonTextSelected]}>
                  {r.label}
                </Text>
              </Pressable>
            );
          })}
        </View>

        <Text style={styles.sectionTitle}>상세 설명 (선택)</Text>
        <TextInput
          style={styles.descInput}
          placeholder="상황을 자세히 적어주시면 검토에 도움이 됩니다."
          value={description}
          onChangeText={setDescription}
          multiline
          maxLength={2000}
          textAlignVertical="top"
        />
        <Text style={styles.charCount}>{description.length}/2000</Text>

        <Pressable
          accessibilityRole="button"
          style={[styles.submitBtn, (!reportType || submitting || (newsReport && !post)) && styles.disabled]}
          disabled={!reportType || submitting || (newsReport ? !post : preview && !partnerName)}
          onPress={onSubmit}
        >
          {submitting ? (
            <ActivityIndicator color="#FFF" />
          ) : (
            <Text style={styles.submitText}>{preview ? '완료 화면 미리보기' : '신고 접수'}</Text>
          )}
        </Pressable>

        <Text style={styles.footer}>
          {preview ? '미리보기에서는 실제 신고가 전송되지 않아요.' : '허위 신고가 반복되면 서비스 이용이 제한될 수 있어요.'}
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  postPreview: { backgroundColor: '#F6F6F6', padding: 16, borderRadius: 12, gap: 6 },
  container: { flex: 1, backgroundColor: '#FFF' },
  receipt: { flex: 1, padding: 24, gap: 12 },
  receiptAction: { padding: 20 },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    paddingTop: 50,
    borderBottomWidth: 1,
    borderBottomColor: '#EAEAEA',
  },
  back: { ...TYPE.action, color: '#666' },
  headerTitle: { ...TYPE.heading, color: '#1A1A1A' },
  body: { padding: 16, paddingBottom: 32 },
  intro: { ...TYPE.supporting, color: '#555', marginBottom: 20 },
  sectionTitle: {
    ...TYPE.label,
    color: '#1A1A1A',
    marginTop: 12,
    marginBottom: 8,
  },
  reasonList: { gap: 6 },
  reasonItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    paddingHorizontal: 12,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#EAEAEA',
    backgroundColor: '#FAFAFA',
  },
  reasonItemSelected: { borderColor: '#1A1A1A', backgroundColor: '#FFF' },
  radio: {
    width: 16,
    height: 16,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: '#BBB',
    marginRight: 10,
  },
  radioSelected: { borderColor: '#1A1A1A', backgroundColor: '#1A1A1A' },
  reasonText: { ...TYPE.supporting, color: '#555' },
  reasonTextSelected: { color: '#1A1A1A', fontWeight: '600' },
  descInput: {
    ...TYPE.body,
    borderWidth: 1,
    borderColor: '#DDD',
    borderRadius: 8,
    padding: 12,
    minHeight: 100,
    backgroundColor: '#FFF',
  },
  charCount: { ...TYPE.caption, textAlign: 'right', color: COLORS.sub, marginTop: 4 },
  submitBtn: {
    backgroundColor: '#1A1A1A',
    paddingVertical: 14,
    borderRadius: 8,
    alignItems: 'center',
    marginTop: 24,
  },
  submitText: { ...TYPE.action, color: '#FFF' },
  disabled: { opacity: 0.5 },
  footer: { ...TYPE.caption, color: COLORS.sub, textAlign: 'center', marginTop: 16 },
});
