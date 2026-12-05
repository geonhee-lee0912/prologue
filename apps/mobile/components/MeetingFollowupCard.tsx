import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { isMeetingPending } from '../domain/home';
import { FEEDBACK_CRITERIA, FEEDBACK_SCOPE_LABELS, meetingFeedbackKey, type FeedbackKey, type FeedbackScope } from '../domain/meeting-feedback';
import type { GalpiMessage, Meeting } from '../domain/types';
import { useAppStore } from '../state/app-store';
import { RADIUS, SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text, TextInput } from './AppText';
import { MeetingVenueReview } from './MeetingVenueReview';

function Choice({ label, onPress, selected, disabled }: { label: string; onPress: () => void; selected?: boolean; disabled?: boolean }) {
  const t = useTheme();
  return <Pressable accessibilityRole="button" accessibilityState={{ selected, disabled }} disabled={disabled} onPress={onPress}
    style={({ pressed }) => [styles.choice, { borderColor: selected ? t.ink : t.line, backgroundColor: selected ? t.ink : t.bg, opacity: pressed || disabled ? 0.6 : 1 }]}>
    <Text style={[TYPE.action, { color: selected ? t.onInk : t.ink }]}>{label}</Text>
  </Pressable>;
}

function FeedbackConfirmation({ meeting }: { meeting: Meeting }) {
  const t = useTheme();
  const save = useAppStore(s => s.saveMeetingFeedbackCriterion);
  const stored = meeting.feedbackCriterion;
  const [editing, setEditing] = useState(false);
  const [choosing, setChoosing] = useState(false);
  const [draft, setDraft] = useState<FeedbackKey | null>(null);
  const key = draft ?? stored?.key ?? meeting.suggestedCriterion;
  const commit = (scope: FeedbackScope) => {
    if (!key && scope !== 'none') return;
    save(meetingFeedbackKey(meeting), key ?? null, scope);
    setEditing(false);
    setChoosing(false);
    setDraft(null);
  };
  if (stored && !editing) {
    const summary = stored.scope === 'none' ? '이번 후기는 다음 제안에 반영하지 않아요.'
      : FEEDBACK_CRITERIA[stored.key].text + ' · ' + (stored.usedFor ? '한 번 반영했어요' : FEEDBACK_SCOPE_LABELS[stored.scope]);
    return <View style={styles.section}>
      <Text style={[TYPE.supporting, { color: t.ink }]} accessibilityLiveRegion="polite">{summary}</Text>
      <Choice label="기준 수정" onPress={() => setEditing(true)} />
    </View>;
  }
  return <View style={styles.section}>
    <Text style={[TYPE.supporting, { color: t.sub }]}>후기는 상대에게 보이지 않아요. 고른 기준만 내 소개나 장소 추천에 써요.</Text>
    {key && !choosing ? <View style={styles.section}>
      <Text style={[TYPE.label, { color: t.ink }]}>{FEEDBACK_CRITERIA[key].text}</Text>
      <Choice label="다른 기준 고르기" onPress={() => setChoosing(true)} />
    </View> : <View style={styles.options}>
      {(Object.keys(FEEDBACK_CRITERIA) as FeedbackKey[]).map(option => <Choice key={option} label={FEEDBACK_CRITERIA[option].text}
        selected={key === option} onPress={() => { setDraft(option); setChoosing(false); }} />)}
    </View>}
    <View style={[styles.options, styles.divider, { borderTopColor: t.line }]}>
      {(Object.keys(FEEDBACK_SCOPE_LABELS) as FeedbackScope[]).map(scope => <Choice key={scope} label={FEEDBACK_SCOPE_LABELS[scope]}
        disabled={scope !== 'none' && (!key || choosing)} onPress={() => commit(scope)} />)}
    </View>
    {editing && <Choice label="취소" onPress={() => { setEditing(false); setChoosing(false); setDraft(null); }} />}
  </View>;
}

export function MeetingFollowupCard({ message, style }: { message: Extract<GalpiMessage, { kind: 'meetingFollowup' }>; style: StyleProp<ViewStyle> }) {
  const t = useTheme();
  const router = useRouter();
  const meeting = useAppStore(s => s.meetings.find(m => meetingFeedbackKey(m) === message.meetingKey));
  const room = useAppStore(s => s.connections.find(c => c.id === meeting?.connectionId && !c.ended));
  const answer = useAppStore(s => s.answerMeetingFollowup);
  const [feedback, setFeedback] = useState('');
  const [more, setMore] = useState(false);
  if (!meeting) return null;
  const pending = room && isMeetingPending(meeting, new Date());
  return <View style={[styles.card, style]}>
    <Text style={[TYPE.body, { color: t.ink }]}>{message.text}</Text>
    {message.stage === 'attendance' && pending && !meeting.attendance && <View style={styles.options}>
      <Choice label="만났어요" onPress={() => answer(message.meetingKey, { kind: 'attendance', value: 'met' })} />
      <Choice label="약속을 미뤘어요" onPress={() => answer(message.meetingKey, { kind: 'attendance', value: 'postponed' })} />
      <Choice label="상대가 나오지 않았어요" onPress={() => answer(message.meetingKey, { kind: 'attendance', value: 'noShow' })} />
      <Choice label="만나지 못했어요" onPress={() => answer(message.meetingKey, { kind: 'attendance', value: 'notMet' })} />
      <Choice label="답하지 않을게요" onPress={() => answer(message.meetingKey, { kind: 'attendance', value: 'declined' })} />
    </View>}
    {message.stage === 'closed' && room && <View style={styles.section}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: more }} onPress={() => setMore(!more)} style={styles.link}>
        <Text style={[TYPE.action, { color: t.sub }]}>{more ? '접기' : '다른 선택 보기'}</Text>
      </Pressable>
      {more && <View style={styles.options}>
        <Choice label="새 약속 제안" onPress={() => router.push({ pathname: '/chat/meeting/[id]', params: { id: room.id } })} />
        <Choice label="연결 종료" onPress={() => router.push({ pathname: '/chat/end/[id]', params: { id: room.id } })} />
        <Choice label="안전 문의" onPress={() => router.push('/my/inquiry')} />
      </View>}
    </View>}
    {message.stage === 'reflection' && meeting.attendance === 'met' && <>
      {pending && <View style={styles.section}>
        <TextInput accessibilityLabel="갈피에게만 남기는 만남 후기" value={feedback} onChangeText={setFeedback} multiline
          placeholder="갈피에게만 남기는 후기" placeholderTextColor={t.sub}
          style={[TYPE.body, styles.input, { color: t.ink, backgroundColor: t.bg, borderColor: t.line }]} />
        <View style={styles.options}>
          <Choice label="후기 남기기" disabled={!feedback.trim()} onPress={() => {
            answer(message.meetingKey, { kind: 'feedback', text: feedback }); setFeedback('');
          }} />
          <Choice label="건너뛰기" onPress={() => answer(message.meetingKey, { kind: 'skipFeedback' })} />
        </View>
      </View>}
      <MeetingVenueReview meeting={meeting} />
    </>}
    {message.stage === 'criterion' && meeting.attendance === 'met' && meeting.feedbackGiven && <FeedbackConfirmation meeting={meeting} />}
  </View>;
}

const styles = StyleSheet.create({
  card: { minWidth: 0, padding: SPACE.m, gap: SPACE.s },
  section: { minWidth: 0, gap: SPACE.s },
  options: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.xs },
  link: { minHeight: 44, alignSelf: 'flex-start', justifyContent: 'center' },
  choice: { minHeight: 44, maxWidth: '100%', justifyContent: 'center', alignItems: 'center', borderRadius: RADIUS.chip,
    paddingHorizontal: SPACE.m, borderWidth: StyleSheet.hairlineWidth },
  divider: { paddingTop: SPACE.s, borderTopWidth: StyleSheet.hairlineWidth },
  input: { minHeight: 64, borderWidth: StyleSheet.hairlineWidth, borderRadius: RADIUS.chip, padding: SPACE.s },
});
