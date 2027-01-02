import { Ionicons } from '@expo/vector-icons';
import { VENUE_FEEDBACK_NOTE_MAX_LENGTH, VENUE_FEEDBACK_TAG_PAIRS, VENUE_FEEDBACK_TAGS, type VenueFeedbackInput, type VenueFeedbackTag } from '@prologue/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/AppText';
import { BottomCTA, Button, CheckMark, confirm, TextButton, TextField } from '../../../components/ds';
import { Header, Screen } from '../../../components/ui';
import type { Meeting } from '../../../domain/types';
import { canReviewVenue, reviewKey, hasServerVisit } from '../../../domain/venue-reviews';
import { api } from '../../../lib/api';
import { authStorage } from '../../../lib/auth-storage';
import { useAppStore } from '../../../state/app-store';
import { COLORS, GUTTER, RADIUS, SPACE, TYPE } from '../../../theme/tokens';

const groupLabels = ['대화 분위기', '자리 간격', '찾아가는 길'];

export default function VenueReviewScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const back = () => router.canGoBack() ? router.back() : router.replace('/galpi/chat');
  const meeting = useAppStore(s => s.meetings.find(m => reviewKey(m) === id));
  const preview = useAppStore(s => s.venueReviewPreview);
  const available = meeting && canReviewVenue(meeting, new Date()) && (hasServerVisit(meeting) || (__DEV__ && preview));
  return <Screen>
    <Header title="장소 후기" onBack={back} />
    {available ? <VenueForm key={id} id={id} meeting={meeting} back={back} /> :
      <View style={styles.body}><Text style={styles.description}>방문한 약속에서 장소를 확인한 뒤 후기를 남길 수 있어요.</Text></View>}
  </Screen>;
}

function VenueForm({ id, meeting, back }: { id: string; meeting: Meeting; back: () => void }) {
  const ownPreview = useAppStore(s => s.previewVenueReviews[id]);
  const savePreview = useAppStore(s => s.savePreviewVenueReview);
  const [original, setOriginal] = useState<VenueFeedbackInput | null>(null);
  const [tags, setTags] = useState<VenueFeedbackTag[]>([]);
  const [note, setNote] = useState('');
  const [share, setShare] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [attempt, setAttempt] = useState(0);
  const lock = useRef(false);
  const live = useRef(false);
  const owner = useRef<string | null>(null);
  const hasFeedback = tags.length > 0 || note.trim().length > 0;
  useEffect(() => {
    live.current = true;
    return () => { live.current = false; };
  }, []);
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoaded(false);
    setError('');
    async function load() {
      let value: VenueFeedbackInput | null = ownPreview ?? null;
      if (meeting.reviewAppointmentId) {
        const token = await authStorage.getAccessToken();
        owner.current = await authStorage.currentAccount();
        if (!token || !owner.current) throw new Error();
        value = await api.myVenueFeedback(token, meeting.reviewAppointmentId, controller.signal);
      }
      if (active) {
        setOriginal(value);
        setTags(value?.tags ?? []);
        setNote(value?.note ?? '');
        setShare(value?.useForRecommendations ?? false);
        setLoaded(true);
      }
    }
    void load().catch(() => { if (active) setError('후기를 불러오지 못했어요. 다시 시도해 주세요.'); });
    return () => { active = false; controller.abort(); };
  }, [ownPreview, meeting.reviewAppointmentId, attempt]);

  async function save(remove: boolean) {
    if (lock.current || !loaded || (!remove && !hasFeedback)) return;
    lock.current = true;
    setBusy(true); setError('');
    const input = remove ? null : { tags, note: note.trim(), useForRecommendations: tags.length > 0 && share };
    try {
      if (meeting.reviewAppointmentId) {
        const token = await authStorage.getAccessToken();
        if (!token || !owner.current || owner.current !== await authStorage.currentAccount()) throw new Error();
        await api.saveVenueFeedback(token, meeting.reviewAppointmentId, input);
      } else if (!savePreview(id, input)) throw new Error();
      if (live.current) back();
    } catch {
      if (live.current) setError('변경 내용을 저장하지 못했어요. 다시 시도해 주세요.');
    } finally {
      lock.current = false;
      if (live.current) setBusy(false);
    }
  }
  return <KeyboardAvoidingView style={styles.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
      <View style={styles.venue}>
        <View style={styles.pin}><Ionicons name="location" size={22} color={COLORS.ink} /></View>
        <View style={{ flex: 1 }}><Text style={TYPE.heading}>{meeting.place}</Text>
          {!!meeting.address && <Text style={styles.meta}>{meeting.address}</Text>}</View>
      </View>
      {loaded ? <>
        <View style={styles.lead}><Text accessibilityRole="header" style={TYPE.title}>이곳에서 대화하기 어땠나요?</Text>
          <Text style={styles.description}>기억나는 항목을 고르거나 직접 적어 주세요.</Text></View>
        {VENUE_FEEDBACK_TAG_PAIRS.map((pair, index) => <View key={pair[0]} style={styles.group}>
          <Text style={TYPE.label}>{groupLabels[index]}</Text>
          <View style={styles.options}>{pair.map(tag => {
            const selected = tags.includes(tag);
            return <Pressable key={tag} accessibilityRole="button" accessibilityState={{ selected }} disabled={busy}
              onPress={() => {
                const others = tags.filter(t => !pair.some(p => p === t));
                const next = selected ? others : [...others, tag];
                setTags(next);
                if (!next.length) setShare(false);
              }} style={[styles.option, selected && styles.selected]}>
              <Text style={[styles.optionText, selected && styles.selectedText]}>{VENUE_FEEDBACK_TAGS[tag]}</Text>
            </Pressable>;
          })}</View>
        </View>)}
        <View style={styles.group}>
          <View style={styles.noteHeader}>
            <Text style={TYPE.label}>장소에 대한 한 줄</Text>
            <View style={styles.privacy}><Ionicons accessible={false} name="lock-closed-outline" size={13} color={COLORS.sub} />
              <Text style={styles.smallText}>나만 보기</Text></View>
          </View>
          <TextField accessibilityLabel="장소에 대한 한 줄" accessibilityHint="작성한 글은 나만 볼 수 있어요."
            value={note} onChangeText={setNote} editable={!busy} multiline style={styles.noteInput}
            maxLength={VENUE_FEEDBACK_NOTE_MAX_LENGTH} placeholder="창가 자리는 음악 소리가 작아서 좋았어요." />
          <Text style={[styles.smallText, styles.counter]}>{note.length}/{VENUE_FEEDBACK_NOTE_MAX_LENGTH}</Text>
        </View>
        {meeting.venueId ? <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: share, disabled: busy || !tags.length }} disabled={busy || !tags.length}
          onPress={() => setShare(!share)} style={styles.consent}>
          <CheckMark checked={share} />
          <View style={{ flex: 1, gap: SPACE.xs }}><Text style={TYPE.action}>고른 항목을 장소 추천에 보태기</Text>
            <Text style={styles.description}>동의하면 선택한 항목만 익명으로 모아요.</Text></View>
        </Pressable> : <Text style={styles.description}>직접 입력한 장소는 내 후기로만 저장해요.</Text>}
        {original && <View style={styles.remove}><TextButton label="후기 삭제" disabled={busy} onPress={async () => {
          if (await confirm({ title: '내 후기를 지울까요?', message: '내 후기를 지우면 장소 추천 집계에서도 빠져요.', confirmLabel: '삭제하기', cancelLabel: '유지하기', danger: true })) void save(true);
        }} /></View>}
      </> : !error && <Text style={styles.description}>내 후기를 불러오는 중이에요.</Text>}
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>}
    </ScrollView>
    <BottomCTA>{!loaded && error ?
      <Button label="다시 불러오기" onPress={() => setAttempt(a => a + 1)} /> :
      <Button label="후기 저장" loading={busy} disabled={!loaded || !hasFeedback} onPress={() => void save(false)} />}</BottomCTA>
  </KeyboardAvoidingView>;
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  body: { paddingHorizontal: GUTTER.screen, paddingTop: SPACE.m, paddingBottom: SPACE.xl, gap: SPACE.xl },
  venue: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, backgroundColor: COLORS.fill, borderRadius: RADIUS.l, padding: SPACE.l },
  pin: { backgroundColor: COLORS.bg, borderRadius: RADIUS.s, padding: SPACE.s }, meta: { ...TYPE.notice, color: COLORS.sub, marginTop: 2 },
  lead: { gap: SPACE.xs }, description: { ...TYPE.supporting, color: COLORS.sub }, group: { gap: SPACE.s },
  noteHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.s },
  privacy: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  noteInput: { minHeight: 96 },
  smallText: { ...TYPE.caption, color: COLORS.sub },
  counter: { alignSelf: 'flex-end', fontVariant: ['tabular-nums'] },
  options: { flexDirection: 'row', gap: SPACE.s }, option: { flex: 1, minHeight: 46, alignItems: 'center', justifyContent: 'center',
    paddingHorizontal: SPACE.xs, paddingVertical: SPACE.xs, borderRadius: RADIUS.m, backgroundColor: COLORS.fill },
  optionText: { ...TYPE.action, textAlign: 'center', color: COLORS.sub }, selected: { backgroundColor: COLORS.ink, borderColor: COLORS.ink },
  selectedText: { color: COLORS.bg }, consent: { flexDirection: 'row', gap: SPACE.s, alignItems: 'flex-start',
    borderTopWidth: StyleSheet.hairlineWidth, borderColor: COLORS.line, paddingTop: SPACE.l },
  remove: { alignItems: 'flex-start' },
  error: { ...TYPE.supporting, color: COLORS.danger },
});
