/**
 * @screen D1 소개 편지, D2 넘긴 이유 — 앱 IA v2 4.1, 5장
 * 후보가 둘이면 이야기 한 줄로 고르고, 고른 쪽만 열린다(revealedProfile).
 * 넘긴 이유는 자유 입력, 건너뛸 수 있고, 상대에게 전달되지 않는다고 적는다.
 */
import { CONDUCT_COPY } from '@prologue/shared';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { type ReactNode, useCallback, useEffect, useReducer, useRef, useState } from 'react';
import { AppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../components/AppText';
import { LetterView } from '../../components/LetterView';
import { IntroPostcard, LetterTasteLink } from '../../components/IntroPostcard';
import { AcceptanceWaiting, TicketPicker } from '../../components/LetterAcceptance';
import { Button, Empty, GalpiText, Header, IconButton, Screen } from '../../components/ui';
import { connectsFree } from '../../domain/actions';
import { availableConnectionTickets, expiryLabel, isLetterClosed, letterCardView, letterStampPhoto, revealedProfile, waitsForPartner } from '../../domain/letters';
import { timeLeftLabel, untilLabel } from '../../domain/time';
import { letterActionFailureText, type LetterAction } from '../../domain/letter-action';
import { answerLetterOn, refreshServerLetters, shareLetterOn, withdrawLetterOn, type LetterSyncResult } from '../../lib/letters-sync';
import { useAppStore } from '../../state/app-store';
import { TYPE, RADIUS, SPACE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

/** 상대의 답을 기다리는 동안 편지를 다시 받는 간격 */
const PARTNER_CHECK_MS = 30_000;

export default function LetterScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const t = useTheme();
  const letters = useAppStore(s => s.letters);
  const letter = letters.find(l => l.id === id);
  const appliedTaste = useAppStore(s => s.privateLetterTaste?.appliedTo[id]);
  const correctedTaste = useAppStore(s => !!s.privateLetterTaste?.corrections.some(item => item.letterId === id));
  const tickets = useAppStore(s => s.tickets);
  const userName = useAppStore((s) => s.userName);
  const rooms = useAppStore(s => s.connections);
  const member = useAppStore(s => s.galpiChatAccess === 'member');
  const connection = rooms.find(c => c.letterId === id);
  const choose = useAppStore((s) => s.chooseLetterCandidate);
  // 서버 계정이면 서버로, 예시 계정이면 앱 안에서 (lib/letters-sync).
  // 서버의 답을 기다렸다가 성공했을 때만 넘어가고, 실패하면 화면을 그대로 두고 안내한다 — 적은 넘긴 이유도 남는다
  const serverLetters = useAppStore(s => s.serverLetters);
  const [sending, setSending] = useState<LetterAction>();
  const [failure, setFailure] = useState<{ action: LetterAction; text: string }>();
  const run = async (action: LetterAction, call: () => Promise<LetterSyncResult>, onDone?: () => void) => {
    if (sending) return;
    setSending(action);
    setFailure(undefined);
    const result = await call();
    setSending(undefined);
    if (result === 'ok') onDone?.();
    else setFailure({ action, text: letterActionFailureText(action, result) });
  };
  const allowSharing = (letterId: string) => void run('share', () => shareLetterOn(letterId));
  const withdraw = (letterId: string) => void run('withdraw', () => withdrawLetterOn(letterId));
  const answer = (letterId: string, choice: 'accept' | 'pass', options?: { reason?: string; ticketId?: string }, onDone?: () => void) =>
    void run(choice, () => answerLetterOn(letterId, choice, options), onDone);
  const failureLine = (action: LetterAction) => failure?.action === action &&
    <Text style={[TYPE.supporting, { color: t.sub }]} accessibilityLiveRegion="polite">{failure.text}</Text>;
  const [asking, setAsking] = useState(false);
  const [choosingFor, setChoosingFor] = useState<string>();
  const [confirmingWithdrawal, setConfirmingWithdrawal] = useState(false);
  const [reason, setReason] = useState('');
  const [, refreshClock] = useReducer((n: number) => n + 1, 0);
  const expiresAt = letter?.expiresAt;
  const showsTimeLeft = letter?.status === 'open' || letter?.status === 'sharingRequested'
    || letter?.status === 'profileOpen' || letter?.status === 'acceptedWaiting';
  useEffect(() => {
    if (!expiresAt) return;
    const deadline = Date.parse(expiresAt);
    let timer: ReturnType<typeof setTimeout>;
    function scheduleUpdate() {
      const remaining = deadline - Date.now();
      if (!(remaining > 0)) return;
      const delay = showsTimeLeft ? (remaining % 60_000 || 60_000) : remaining;
      timer = setTimeout(() => {
        refreshClock();
        scheduleUpdate();
      }, delay);
    }
    scheduleUpdate();
    return () => clearTimeout(timer);
  }, [expiresAt, showsTimeLeft]);
  const markLetterOpened = useAppStore(s => s.markLetterOpened);
  useEffect(() => {
    if (letter && !letter.openedByMe && !isLetterClosed(letter, new Date(), connection?.ended)) markLetterOpened(letter.id);
  }, [letter, connection?.ended, markLetterOpened]);
  // 상대 사진 표는 한 시간 뒤 끝난다 — 화면에 들어올 때·앱이 앞으로 올 때 편지를 다시 받아 새 표로 바꾼다 (예시 계정은 그대로)
  const focused = useRef(false);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    void refreshServerLetters();
    return () => { focused.current = false; };
  }, []));
  useEffect(() => {
    const foreground = AppState.addEventListener('change', status => { if (status === 'active' && focused.current) void refreshServerLetters(); });
    return () => foreground.remove();
  }, []);
  // 상대의 공개 허락·수락을 기다리는 동안은 화면이 켜져 있으면 30초마다 다시 받는다 — 상대에게는 아무것도 보이지 않는다
  const waiting = serverLetters && !!letter && waitsForPartner(letter, new Date());
  useFocusEffect(useCallback(() => {
    if (!waiting) return;
    const timer = setInterval(() => { if (AppState.currentState === 'active') void refreshServerLetters(); }, PARTNER_CHECK_MS);
    return () => clearInterval(timer);
  }, [waiting]));

  const close = () => (router.canGoBack() ? router.back() : router.replace('/galpi/chat'));

  if (!letter) {
    return (
      <Screen edges={['top', 'bottom']}>
        <Header title="갈피가 소개해요" onBack={close} />
        <Empty text="편지를 찾을 수 없어요." />
      </Screen>
    );
  }

  const now = new Date();
  // 멤버십 중에는 연결권 없이 수락한다. 무시한 뒤 갚을 연결이 남았으면 한 번은 연결권으로 (컨셉 v2 4.3·5.1)
  // 서버 계정은 연결권을 고르지 않는다 — 연결권 정산은 사람과의 대화 단계에서 잇는다
  const free = serverLetters || connectsFree({ letters, connections: rooms }, member, now);
  const closed = isLetterClosed(letter, now, connection?.ended);
  const profile = closed ? null : revealedProfile(letter);
  const candidate = letter.candidates.find(c => c.id === letter.chosenCandidateId);
  const firstLetter = candidate?.introductionReason || candidate?.storyLine;
  const onCorrectTaste = firstLetter ? () => router.push({ pathname: '/galpi/chat', params: { tasteLetter: letter.id } }) : undefined;
  const deadline = new Date(letter.expiresAt);
  const deadlineLine = showsTimeLeft && !closed && (
    <View style={styles.deadlineLine}>
      <View style={styles.timeBadge}>
        <Ionicons accessible={false} name="time-outline" size={16} color={t.ink} />
        <Text style={[TYPE.action, { color: t.ink }]}>{timeLeftLabel(deadline, now)}</Text>
      </View>
      <Text style={[TYPE.notice, { color: t.sub }]}>{untilLabel(deadline)}</Text>
    </View>
  );

  const finishPass = (withReason: boolean) => {
    answer(letter.id, 'pass', { reason: withReason ? reason : undefined }, close);
  };

  let body: ReactNode;
  if (closed) {
    body = <View style={styles.closedPage}>
      <View style={[styles.closedMark, { backgroundColor: t.fill }]}><Ionicons name="mail-open-outline" size={24} color={t.sub} /></View>
      <Text style={[TYPE.label, { color: t.ink, textAlign: 'center' }]}>{letterCardView(letter, now, !!connection?.ended).text}</Text>
      <Pressable accessibilityRole="button" onPress={() => router.dismissTo('/galpi/chat')} style={styles.closedLink}>
        <Text style={[TYPE.action, { color: t.sub }]}>갈피 대화방으로 돌아가기</Text>
      </Pressable>
    </View>;
  } else if (asking) {
    body = (
      <View style={styles.pad}>
        <GalpiText>어떤 점이 아니었는지 말해 주면 다음 편지에 반영할게요.</GalpiText>
        <Text style={[styles.note, { color: t.sub }]}>이 말은 상대에게 전달되지 않아요. 서고에만 남아요.</Text>
        <TextInput
          value={reason}
          onChangeText={setReason}
          multiline
          placeholder="편하게 적어 주세요"
          placeholderTextColor={t.sub}
          style={[styles.reason, { backgroundColor: t.fill, color: t.ink, borderColor: t.fill }]}
        />
        <View style={styles.row}>
          <Button variant="secondary" label="건너뛰기" disabled={!!sending} onPress={() => finishPass(false)} />
          <Button label="남기기" disabled={!reason.trim() || !!sending} onPress={() => finishPass(true)} />
        </View>
        {failureLine('pass')}
      </View>
    );
  } else if (letter.status === 'choosing') {
    body = (
      <View style={styles.pad}>
        <GalpiText>{userName} 님과 맞을 것 같은 분이 두 분 있어요. 어느 분 이야기를 먼저 들려드릴까요?</GalpiText>
        {letter.candidates.map((c) => (
          <Pressable
            key={c.id}
            accessibilityRole="button"
            onPress={() => choose(letter.id, c.id)}
            style={[styles.story, { borderColor: t.fill, backgroundColor: t.fill }]}
          >
            <GalpiText>{c.storyLine}</GalpiText>
          </Pressable>
        ))}
        <Text style={[styles.note, { color: t.sub }]}>{expiryLabel(letter)}</Text>
        <Pressable accessibilityRole="button" onPress={() => setAsking(true)}>
          <Text style={[styles.link, { color: t.sub }]}>이번엔 두 분 다 넘길게요</Text>
        </Pressable>
      </View>
    );
  } else if (letter.status === 'open' || letter.status === 'sharingRequested') {
    const waiting = letter.status === 'sharingRequested';
    const stampPhoto = letterStampPhoto(letter, now, connection?.ended);
    body = (
      <ScrollView contentContainerStyle={[styles.letterPage, styles.reasonPage]}>
        {deadlineLine}
        {/* 공개 대기 안내는 같은 엽서 안 '갈피 드림' 아래에 둔다 (운영자 화면 검토 2026-12-10) */}
        <IntroPostcard key={letter.id} recipient={userName} text={firstLetter ?? ''} portraitUri={stampPhoto ?? undefined}
          footer={waiting ? <>
            <View style={styles.privacy}>
              <Ionicons accessible={false} style={styles.statusIcon} name="mail-outline" size={18} color={t.sub} />
              <View style={styles.privacyCopy}>
                <Text accessibilityRole="header" style={[TYPE.label, { color: t.ink }]}>
                  {confirmingWithdrawal ? '이번 소개를 그만둘까요?' : '상대의 공개 동의를 기다리고 있어요'}
                </Text>
                <Text style={[TYPE.supporting, { color: t.sub }]}>
                  {confirmingWithdrawal ? '그만두면 두 분의 편지가 닫혀요.' : '상대도 동의하면 추가 사진과 전체 소개를 볼 수 있어요.'}
                </Text>
              </View>
            </View>
            <View style={styles.row}><Button variant="secondary" label={confirmingWithdrawal ? '계속 기다리기' : '갈피 대화방으로 돌아가기'}
              onPress={() => confirmingWithdrawal ? setConfirmingWithdrawal(false) : router.dismissTo('/galpi/chat')} /></View>
            <Pressable accessibilityRole="button" style={styles.pass} onPress={() => {
              if (confirmingWithdrawal) withdraw(letter.id);
              else setConfirmingWithdrawal(true);
            }}>
              <Text style={[TYPE.action, { color: t.sub }]}>{confirmingWithdrawal ? '편지 닫고 그만두기' : '이번 소개 그만두기'}</Text>
            </Pressable>
            {failureLine('withdraw')}
          </> : undefined} />
        <View style={styles.readerTools}>
          {appliedTaste && <View accessible accessibilityLabel={`나에게만. ${appliedTaste}`}
            style={[styles.privateNote, { borderColor: t.line, backgroundColor: t.bg }]}>
            <View style={styles.privateLabel}>
              <Ionicons accessible={false} name="lock-closed-outline" size={14} color={t.sub} />
              <Text style={[TYPE.action, { color: t.sub }]}>나에게만</Text>
            </View>
            <Text style={[TYPE.supporting, { color: t.ink }]}>{appliedTaste}</Text>
          </View>}
          {onCorrectTaste && <LetterTasteLink onPress={onCorrectTaste} corrected={correctedTaste} />}
        </View>
        {!waiting && <View style={[styles.decision, { borderColor: t.line }]}>
          <View style={styles.privacy}>
            <Ionicons accessible={false} style={styles.statusIcon} name="lock-closed-outline" size={18} color={t.sub} />
            <View style={styles.privacyCopy}>
              <Text style={[TYPE.supporting, { color: t.sub }]}>두 분 모두 동의하면 서로의 전체 프로필이 열려요. 대화는 그다음에 결정해요.</Text>
            </View>
          </View>
          <Text style={[TYPE.supporting, { color: t.sub }]}>{CONDUCT_COPY.beforeAccept}</Text>
          <View style={styles.row}><Button label="프로필 공개에 동의하기" disabled={!!sending} onPress={() => allowSharing(letter.id)} /></View>
          {failureLine('share')}
          <Pressable accessibilityRole="button" onPress={() => setAsking(true)} style={styles.pass}>
            <Text style={[TYPE.action, { color: t.sub }]}>이번 소개 넘기기</Text>
          </Pressable>
        </View>}
      </ScrollView>
    );
  } else if (profile) {
    let footer: ReactNode = null;
    if (letter.status === 'profileOpen') {
      footer = (
        <>
          <Text style={[TYPE.supporting, { color: t.sub }]}>{CONDUCT_COPY.beforeAccept}</Text>
          {/* 결정 버튼은 첫 편지와 같은 모양 — 주 버튼 아래 글자 버튼 (운영자 화면 검토 2026-12-10) */}
          <View style={styles.row}>
            <Button label="이야기 나눠볼게요" disabled={!!sending} onPress={() => free ? answer(letter.id, 'accept') : setChoosingFor(letter.id)} />
          </View>
          {failureLine('accept')}
          <Pressable accessibilityRole="button" onPress={() => setAsking(true)} style={styles.pass}>
            <Text style={[TYPE.action, { color: t.sub }]}>이번엔 넘길게요</Text>
          </Pressable>
          {choosingFor === letter.id && !free && <TicketPicker name={profile.name} owed={member}
            tickets={availableConnectionTickets(tickets, letters, now, rooms)} onClose={() => setChoosingFor(undefined)}
            onAccept={ticketId => answer(letter.id, 'accept', { ticketId })}
            onShop={() => { setChoosingFor(undefined); router.push('/shop/connection-ticket'); }} />}
        </>
      );
    } else if (letter.status === 'connected' && connection) {
      footer = (
        <View style={styles.row}>
          <Button label="대화하러 가기" onPress={() => router.dismissTo(`/chat/${connection.id}`)} />
        </View>
      );
    }
    body = (
      <ScrollView key={letter.status === 'acceptedWaiting' ? 'waiting' : 'profile'} contentContainerStyle={showsTimeLeft ? styles.letterPage : styles.pad}>
        {deadlineLine}
        {letter.status === 'acceptedWaiting' && <AcceptanceWaiting name={profile.name}
          ticket={tickets.find(ticket => ticket.id === letter.reservedTicketId)}
          onChat={() => router.dismissTo('/galpi/chat')} />}
        <LetterView key={letter.id} profile={profile} footer={footer} showPhoto={!connection?.ended}
          firstLetter={firstLetter ? { text: firstLetter, recipient: userName, portraitUri: profile.photoUri ?? undefined, onCorrectTaste } : undefined} />
      </ScrollView>
    );
  } else {
    body = <Empty text="닫힌 편지예요." />;
  }

  return (
    <Screen edges={['top', 'bottom']}>
      <Header title={profile && !asking ? profile.name + ' 님 프로필' : '갈피가 소개해요'} onBack={close}
        right={!closed && letter.chosenCandidateId && !asking ? <IconButton name="ellipsis-horizontal" label="차단·신고"
          onPress={() => router.push({ pathname: '/my/safety', params: { letterId: letter.id } })} /> : undefined} />
      {body}
    </Screen>
  );
}

const styles = StyleSheet.create({
  closedPage: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: SPACE.xl, gap: SPACE.m },
  closedMark: { width: 54, height: 54, borderRadius: 27, alignItems: 'center', justifyContent: 'center' },
  closedLink: { minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACE.m },
  letterPage: { paddingHorizontal: SPACE.l, paddingTop: SPACE.m, paddingBottom: SPACE.l, gap: SPACE.m },
  reasonPage: { flexGrow: 1, backgroundColor: '#F5F6F5', paddingBottom: SPACE.xl },
  deadlineLine: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', columnGap: SPACE.s, rowGap: SPACE.xs },
  timeBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: SPACE.xs,
    borderRadius: RADIUS.chip, backgroundColor: '#E4E9E5' },
  readerTools: { paddingHorizontal: SPACE.xs },
  privateNote: { borderRadius: RADIUS.card, borderWidth: StyleSheet.hairlineWidth, padding: SPACE.m, gap: SPACE.xs },
  privateLabel: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  decision: { borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: SPACE.xs,
    paddingTop: SPACE.l, paddingBottom: SPACE.xs, gap: SPACE.xs },
  privacy: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.s, marginBottom: SPACE.s },
  privacyCopy: { flex: 1, gap: SPACE.xs },
  statusIcon: { marginTop: 2 },
  pass: { minHeight: 44, justifyContent: 'center', alignItems: 'center' },
  pad: { padding: SPACE.l, gap: SPACE.m },
  note: TYPE.caption,
  row: { flexDirection: 'row', gap: SPACE.s },
  story: { borderWidth: 1, borderRadius: RADIUS.card, padding: SPACE.l },
  link: { ...TYPE.supporting, textDecorationLine: 'underline', textAlign: 'center' },
  reason: { ...TYPE.body, minHeight: 120, borderWidth: 1, borderRadius: RADIUS.card, padding: SPACE.m, textAlignVertical: 'top' },
});
