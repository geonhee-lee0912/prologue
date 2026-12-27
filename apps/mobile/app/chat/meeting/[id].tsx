import { POLICY } from '@prologue/shared';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/AppText';
import { BottomCTA, Button, FormField, TextField } from '../../../components/ds';
import { Empty, Header, IconButton, Screen } from '../../../components/ui';
import { meetingDate } from '../../../components/ProposalCard';
import { newRoomClientId, proposeOn } from '../../../lib/rooms-sync';
import { useAppStore } from '../../../state/app-store';
import { canAnswerMeeting, canEditSentMeeting, confirmedMeeting } from '../../../domain/actions';
import { GUTTER, RADIUS, SPACE, TYPE } from '../../../theme/tokens';
import { meetingPlaces } from '../../../mock/meeting-places';
import { VenueSuggestions, type VenuePreference } from '../../../components/VenueSuggestions';
import { useTheme } from '../../../theme/use-theme';

const weekdays = ['일', '월', '화', '수', '목', '금', '토'];

export default function ProposeMeeting() {
  const { id, replyTo, edit, preview } = useLocalSearchParams<{ id: string; replyTo?: string; edit?: string; preview?: string }>();
  const router = useRouter();
  const t = useTheme();
  const connection = useAppStore(s => s.connections.find(c => c.id === id && !c.ended));
  const send = useAppStore(s => s.sendToPerson);
  const serverRooms = useAppStore(s => s.serverRooms);
  const now = new Date();
  const original = connection?.messages.find(m => m.id === (edit ?? replyTo));
  const meetings = useAppStore(s => s.meetings);
  const confirmed = confirmedMeeting(meetings, connection, replyTo, now);
  const previous = original?.meetingProposal;
  const originalDate = previous ? new Date(previous.when) : null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const firstDay = originalDate ?? today;
  const [month, setMonth] = useState(() => new Date(firstDay.getFullYear(), firstDay.getMonth(), 1));
  const [day, setDay] = useState<Date | null>(() => originalDate && new Date(originalDate.getFullYear(), originalDate.getMonth(), originalDate.getDate()));
  const [time, setTime] = useState(() => originalDate ? [originalDate.getHours(), originalDate.getMinutes()].map(n => String(n).padStart(2, '0')).join(':') : '');
  const [place, setPlace] = useState(previous?.place ?? '');
  const [address, setAddress] = useState(previous?.address);
  const [venueId, setVenueId] = useState(previous?.venueId);
  const [selectedCriteria, setSelectedCriteria] = useState<VenuePreference[]>([]);
  const [searching, setSearching] = useState(preview === 'venue-recommendations' && __DEV__);
  const [query, setQuery] = useState('');
  const terms = query.trim().toLowerCase().split(/\s+/);
  const matches = meetingPlaces.filter(item => terms.every(term =>
    (item.place + ' ' + item.address + ' ' + item.keywords).toLowerCase().includes(term)));
  const selectPlace = (name: string, road?: string, key?: string, criteria: VenuePreference[] = []) => {
    setPlace(name);
    setAddress(road);
    setVenueId(key);
    setSelectedCriteria(criteria);
    setSearching(false);
  };
  const [error, setError] = useState('');
  const sent = useRef(false);
  // 같은 내용을 다시 보내면 같은 번호 — 응답만 잃은 요청이 카드를 두 장 만들지 않는다. 내용을 고치면 새 번호
  const attempt = useRef<{ key: string; clientId: string } | null>(null);
  const back = () => router.canGoBack() ? router.back() : router.replace({ pathname: '/chat/[id]', params: { id } });
  const title = edit ? '약속 제안 수정' : replyTo ? '약속 변경 제안' : '약속 제안';
  if (!connection || (edit && !canEditSentMeeting(original, now)) || (replyTo && !confirmed && !canAnswerMeeting(original, now))) {
    return <Screen><Header title={title} onBack={back} /><Empty text="지금은 제안할 수 없는 약속이에요." /></Screen>;
  }
  const y = month.getFullYear(), m = month.getMonth();
  const count = new Date(y, m + 1, 0).getDate();
  const days = Array.from({ length: Math.ceil((month.getDay() + count) / 7) * 7 }, (_, i) => i + 1 - month.getDay());
  const validTime = /^([01]\d|2[0-3]):[0-5]\d$/.test(time);
  const when = day && validTime ? new Date(day.getFullYear(), day.getMonth(), day.getDate(), Number(time.slice(0, 2)), Number(time.slice(3))) : null;
  const past = when && +when <= +now;
  const unchanged = previous && previous.when === when?.toISOString() && previous.place === place.trim() && previous.address === address;
  const ink = { color: t.ink };
  const submit = () => {
    if (!when || !place.trim() || unchanged || sent.current) return;
    if (+when <= Date.now()) { setError('앞으로 만날 시간을 골라주세요.'); return; }
    sent.current = true;
    if (serverRooms) {
      // 서버 대화방 — 서버가 카드를 만든다. 장소 기준 소모·받는 쪽 미리보기는 예시 계정에만 (약속과 만남 설계 7장)
      const details = { when: when.toISOString(), place: place.trim(), address, venueId };
      const target = edit ? { editPendingId: edit } : replyTo;
      const key = JSON.stringify([details, target ?? null]);
      if (attempt.current?.key !== key) attempt.current = { key, clientId: newRoomClientId() };
      void proposeOn(id, title + ' · ' + meetingDate.format(when) + ' · ' + place.trim(), details, target, undefined, attempt.current.clientId).then(result => {
        if (result === 'ok') { back(); return; }
        sent.current = false;
        setError('보내지 못했어요. 다시 눌러 주세요.');
      });
      return;
    }
    const saved = send(id, title + ' · ' + meetingDate.format(when) + ' · ' + place.trim(),
      { when: when.toISOString(), place: place.trim(), address, venueId }, edit ? { editPendingId: edit } : replyTo);
    if (!saved) {
      sent.current = false;
      setError('대화방에서 약속 상태를 다시 확인해 주세요.');
      return;
    }
    const sentProposal = useAppStore.getState().connections.find(room => room.id === id)?.messages.at(-1);
    if (venueId && sentProposal?.meetingProposal?.venueId === venueId) {
      for (const criterion of selectedCriteria) useAppStore.getState().useVenueFeedbackCriterion(criterion, sentProposal.id);
    }
    if (__DEV__ && Platform.OS === 'web' && window.name === 'prologue-device-frame' &&
      (preview === 'venue-send' || (confirmed && id === 'preview-connection-1'))) {
      const { showMeetingToRecipient } = require('../../../mock/scenarios') as typeof import('../../../mock/scenarios');
      useAppStore.setState(showMeetingToRecipient(useAppStore.getState(), new Date()));
      router.replace({ pathname: '/chat/[id]', params: { id } });
      return;
    }
    back();
  };
  if (searching) return <Screen edges={['top', 'bottom']}>
    <Header title="장소 검색" onBack={() => setSearching(false)} />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
      <TextField accessibilityLabel="장소 검색" placeholder="가게 이름, 지역 또는 주소"
        value={query} onChangeText={setQuery} maxLength={POLICY.meeting.placeMaxChars} />
      <VenueSuggestions places={matches} searching={!!query.trim()} onSelect={(item, criteria) => selectPlace(item.place, item.address, item.venueId, criteria)} />
      {matches.length === 0 && <Text style={[TYPE.supporting, { color: t.sub }]}>검색 결과가 없어요.</Text>}
      {!!query.trim() && <View style={styles.inline}><Button kind="secondary" size={48} label={'‘' + query.trim() + '’ 직접 입력'} onPress={() => selectPlace(query.trim())} /></View>}
    </ScrollView>
  </Screen>;
  return <Screen>
    <Header title={title} onBack={back} />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.body}>
        <Text style={[TYPE.title, ink]}>{connection.name} 님과 언제 만날까요?</Text>
        <View>
          <View style={styles.month}>
            <Text accessibilityRole="header" style={[TYPE.heading, ink]}>{y}년 {m + 1}월</Text>
            <View style={{ flexDirection: 'row' }}>
              {+month > +new Date(today.getFullYear(), today.getMonth(), 1) && <IconButton name="chevron-back" label="이전 달" onPress={() => setMonth(new Date(y, m - 1, 1))} />}
              <IconButton name="chevron-forward" label="다음 달" onPress={() => setMonth(new Date(y, m + 1, 1))} />
            </View>
          </View>
          <View style={styles.grid}>
            {weekdays.map(w => <View key={w} style={styles.week}><Text style={[TYPE.caption, { color: t.sub }]}>{w}</Text></View>)}
            {days.map(d => {
              if (d < 1 || d > count) return <View style={styles.cell} key={d} />;
              const date = new Date(y, m, d), selected = day?.getTime() === +date, disabled = +date < +today;
              return <Pressable key={d} accessibilityRole="button" accessibilityLabel={meetingDate.format(date)} accessibilityState={{ selected, disabled }}
                disabled={disabled} onPress={() => { setDay(date); setError(''); }} style={styles.cell}>
                <View style={[styles.num, selected && { backgroundColor: t.mark }, !selected && +date === +today && { backgroundColor: t.fill }]}>
                  <Text style={[TYPE.action, { color: selected ? t.onMark : t.ink, opacity: disabled ? 0.28 : 1 }]}>{d}</Text>
                </View>
              </Pressable>;
            })}
          </View>
        </View>
        <FormField label="만날 시간" error={((time.length === 5 && !validTime) || past || error) ? (error || (past ? '앞으로 만날 시간을 골라주세요.' : '00:00부터 23:59 사이로 입력해주세요.')) : undefined}>
          <TextField accessibilityLabel="만날 시간, 24시간 기준" placeholder="예: 18:30" keyboardType="number-pad" invalid={(time.length === 5 && !validTime) || !!past || !!error}
            value={time} onChangeText={value => { const n = value.replace(/\D/g, '').slice(0, 4); setTime(n.length > 2 ? n.slice(0, 2) + ':' + n.slice(2) : n); setError(''); }} />
        </FormField>
        <FormField label="만날 장소">
          <Pressable accessibilityRole="button" accessibilityLabel={place ? '장소 변경' : '장소 검색'}
            onPress={() => { setQuery(''); setSearching(true); }}
            style={[styles.placeField, { backgroundColor: t.fill }]}>
            <View style={{ flex: 1, gap: 2 }}>
              <Text style={[TYPE.body, { color: place ? t.ink : t.placeholder }]}>{place || '가게 이름이나 지역으로 검색'}</Text>
              {!!address && <Text style={[TYPE.supporting, { color: t.sub }]}>{address}</Text>}
            </View>
            <Text style={[TYPE.action, { color: t.sub }]}>{place ? '변경' : '검색'}</Text>
          </Pressable>
        </FormField>
      </ScrollView>
      <BottomCTA>
        <Button label={edit ? '수정한 제안 보내기' : replyTo ? '변경 제안 보내기' : '약속 제안 보내기'} disabled={!when || !!past || !place.trim() || !!unchanged} onPress={submit} />
      </BottomCTA>
    </KeyboardAvoidingView>
  </Screen>;
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: GUTTER.screen, paddingVertical: SPACE.lx, gap: SPACE.xl },
  month: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  grid: { flexDirection: 'row', flexWrap: 'wrap' },
  week: { width: '14.2857%', height: 28, alignItems: 'center', justifyContent: 'center' },
  cell: { width: '14.2857%', height: 44, alignItems: 'center', justifyContent: 'center' },
  num: { width: 36, height: 36, borderRadius: RADIUS.pill, alignItems: 'center', justifyContent: 'center' },
  placeField: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, borderRadius: RADIUS.m, paddingHorizontal: SPACE.l, paddingVertical: SPACE.m, minHeight: 52 },
  inline: { flexDirection: 'row' },
});
