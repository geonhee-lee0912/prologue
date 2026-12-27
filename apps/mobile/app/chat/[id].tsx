/**
 * @screen E2 대화 · F1 만남 약속 제안
 * 상대 사진에서 공개 프로필과 내가 받은 소개 편지를 연다.
 * 읽음 표시·온라인 상태 없음(하드룰 6). 연락처 교환은 메뉴 안쪽, 권하지 않는다(하드룰 5).
 */
import { Ionicons } from '@expo/vector-icons';
import { PERSON_CHAT_COPY, POLICY } from '@prologue/shared';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../components/AppText';
import { ChatDateChip, ChatRoomLayout, chatBubbleShape, chatSurfaces, useChatBubbleWidth } from '../../components/ChatRoomLayout';
import { Photo } from '../../components/Photo';
import { FirstReplyNotice } from '../../components/FirstReplyNotice';
import { FirstLetterReader } from '../../components/GalpiProfileStory';
import { FadeCheckCard } from '../../components/FadeCheckCard';
import { politeEndNoteFrom } from '../../domain/conversation-end';
import { meetingDate, meetingTime, ProposalCard } from '../../components/ProposalCard';
import { canAnswerMeeting, canEditSentMeeting, upcomingMeetings } from '../../domain/actions';
import { Empty, Header, IconButton, Screen } from '../../components/ui';
import { revealedProfile } from '../../domain/letters';
import { ROOM_POLL_MS, shouldPollRoom } from '../../domain/room-poll';
import { acceptOn, declineOn, openServerRoom, refreshRoomMessages, sendRoomMessage } from '../../lib/rooms-sync';
import { meetingAnswerFailure } from '../../domain/rooms-server';
import { useAppStore } from '../../state/app-store';
import { TYPE, RADIUS, SPACE } from '../../theme/tokens';
import { ThemeContext, useTheme } from '../../theme/use-theme';
import type { ChatColors } from '../../theme/chat-colors';
import { useChatTheme } from '../../state/chat-theme';

function ChatAvatar({ uri, name, size, onPress }: { uri: string | null; name: string; size: number; onPress?: () => void }) {
  const t = useTheme();
  const avatar = uri ? <Photo uri={uri} name={name} width={size} height={size} rounded={size * 0.35} /> : (
    <View style={{ width: size, height: size, borderRadius: size * 0.35, backgroundColor: t.line, alignItems: 'center', justifyContent: 'center' }}>
      <Ionicons name="person" color={t.sub} size={size * 0.55} />
    </View>
  );
  return onPress ? <Pressable accessibilityRole="button" accessibilityLabel={`${name} 님 소개 프로필 보기`} onPress={onPress}>{avatar}</Pressable> : avatar;
}

const messageTime = new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' });

function MenuItem({ label, onPress, disabled }: { label: string; onPress?: () => void; disabled?: boolean }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" disabled={disabled} onPress={onPress} style={({ pressed }) => [styles.menuItem, pressed && { backgroundColor: t.fill }]}>
      <Text style={{ ...TYPE.body, color: disabled ? t.placeholder : t.ink }}>{label}</Text>
    </Pressable>
  );
}

export default function PersonChatScreen() {
  const theme = useChatTheme(s => s.theme);
  return <ThemeContext.Provider value={theme.ui}><PersonChat colors={theme.colors} /></ThemeContext.Provider>;
}

function PersonChat({ colors }: { colors: ChatColors }) {
  const cardWidth = useChatBubbleWidth();
  const { id } = useLocalSearchParams<{ id: string }>();
  const t = useTheme();
  const router = useRouter();
  const connection = useAppStore((s) => s.connections.find((c) => c.id === id));
  const letter = useAppStore((s) => s.letters.find((l) => l.id === connection?.letterId));
  const sendToPerson = useAppStore((s) => s.sendToPerson);
  const meetings = useAppStore(s => s.meetings);
  const markPersonRead = useAppStore((s) => s.markPersonRead);
  const markCelebrated = useAppStore((s) => s.markCelebrated);
  const serverRooms = useAppStore(s => s.serverRooms);
  const [draft, setDraft] = useState('');
  const [menuOpen, setMenuOpen] = useState(false);
  // 카드 답이 실패하면 그 카드 아래 한 줄 — 훅이라 아래의 이른 반환보다 위에 둔다
  const [cardFailure, setCardFailure] = useState<{ id: string; text: string } | null>(null);
  const scrollRef = useRef<ScrollView>(null);

  const connectionId = connection?.id;
  const messageCount = connection?.messages.length ?? 0;
  const celebrated = connection?.celebrated ?? true;

  useEffect(() => {
    if (!connectionId) return;
    markPersonRead(connectionId);
  }, [connectionId, messageCount, markPersonRead]);

  useEffect(() => {
    if (connectionId && !celebrated) markCelebrated(connectionId);
  }, [connectionId, celebrated, markCelebrated]);

  // 서버 대화방 — 들어올 때·앱이 앞으로 올 때 받고, 열어 둔 동안 몇 초마다 새 메시지를 받는다 (사람과의 대화 설계 2·9장)
  const polling = shouldPollRoom(connection, serverRooms);
  useFocusEffect(useCallback(() => {
    if (!id) return;
    void openServerRoom(id);
    const foreground = AppState.addEventListener('change', status => {
      if (status === 'active') void openServerRoom(id);
    });
    const timer = polling ? setInterval(() => { if (AppState.currentState === 'active') void refreshRoomMessages(id); }, ROOM_POLL_MS) : undefined;
    return () => { foreground.remove(); if (timer) clearInterval(timer); };
  }, [id, polling]));

  const back = () => (router.canGoBack() ? router.back() : router.replace('/friends'));

  if (!connection || connection.blockedByMe) {
    return (
      <Screen edges={['top', 'bottom']}>
        <Header title="대화" onBack={back} />
        <Empty text="대화를 찾을 수 없어요." />
      </Screen>
    );
  }

  const profile = letter && !connection.ended ? revealedProfile(letter) : null;
  const userName = useAppStore.getState().userName;
  const candidate = letter?.candidates.find(c => c.id === letter.chosenCandidateId);
  const firstLetter = profile ? candidate?.introductionReason || candidate?.storyLine : undefined;
  const now = new Date();
  const upcoming = upcomingMeetings(meetings, id, now).find(m => m.place);
  const pinnedId = upcoming?.proposalId ?? connection.messages.find(m => m.meetingProposal?.status === 'confirmed' &&
    m.meetingProposal.when === upcoming?.date && m.meetingProposal.place === upcoming?.place)?.id;
  // 카드 답이 실패하면 그 카드 아래 한 줄 — 다시 받은 카드로 바뀐 약속인지 가린다 (약속과 만남 설계 9장)
  const answerCard = async (messageId: string, run: typeof acceptOn) => {
    setCardFailure(null);
    const result = await run(id, messageId);
    const card = useAppStore.getState().connections.find(c => c.id === id)?.messages.find(m => m.id === messageId);
    const text = meetingAnswerFailure(result, card, new Date());
    if (text) setCardFailure({ id: messageId, text });
  };
  const openDetails = (proposalId: string) => router.push({ pathname: '/chat/appointment/[id]', params: { id, proposalId } });
  const photoUri = connection.ended ? null : profile?.photoUri ?? connection.photoUri;
  const send = () => {
    if (!draft.trim()) return;
    if (serverRooms) void sendRoomMessage(connection.id, draft);
    else sendToPerson(connection.id, draft);
    setDraft('');
  };

  const header = <>
    <View style={styles.headerLeft}>
      <Pressable accessibilityRole="button" accessibilityLabel="뒤로" onPress={back} style={styles.headerBack}>
        <Ionicons name="chevron-back" size={22} color={t.ink} />
      </Pressable>
      <Pressable disabled={!profile} accessible={!!profile} accessibilityRole={profile ? 'button' : undefined}
        accessibilityLabel={profile ? `${connection.name} 프로필 보기` : undefined}
        onPress={() => router.push(`/friend/${id}`)} style={styles.headerPerson}>
        <ChatAvatar uri={photoUri} name={connection.name} size={32} />
        <Text accessibilityRole="header" numberOfLines={1} style={[styles.roomName, { color: t.ink }]}>{connection.name}</Text>
      </Pressable>
    </View>
    <IconButton name="ellipsis-horizontal" label="메뉴" edge="right" onPress={() => setMenuOpen(v => !v)} />
  </>;
  const notice = upcoming && !connection.ended && <Pressable accessibilityRole="button" disabled={!pinnedId} onPress={() => pinnedId && openDetails(pinnedId)} style={[chatSurfaces.notice, styles.pinned, { backgroundColor: t.bg }]}>
    <Ionicons name="calendar-outline" size={18} color={t.mark} />
    <View style={styles.flex}>
      <Text style={[TYPE.action, { color: t.ink }]}>확정된 약속</Text>
      <Text style={[TYPE.supporting, { color: t.sub }]}>{meetingDate.format(new Date(upcoming.date))} · {meetingTime.format(new Date(upcoming.date))} · {upcoming.place}</Text>
    </View>
    {pinnedId && <Ionicons name="chevron-forward" size={16} color={t.sub} />}
  </Pressable>;
  // 상대가 정중히 끝냈으면 갈피가 대신 전한 말을 보인다 (컨셉 v2 4.1)
  const bottom = connection.ended ? (
    <View style={{ backgroundColor: colors.background }}>
      {connection.endKind === 'them' && <View style={[styles.politeEnd, { backgroundColor: t.bg }]}>
        <Text style={[TYPE.action, { color: t.ink }]}>갈피</Text>
        <Text style={[TYPE.supporting, { color: t.sub }]}>{politeEndNoteFrom(connection.name)}</Text>
      </View>}
      <Text style={[styles.ended, { color: t.sub }]}>{connection.endKind === 'closed' ? PERSON_CHAT_COPY.closedNote : '연결이 끝났어요'}</Text>
    </View>
  ) : (
    <View style={[chatSurfaces.composer, styles.inputRow, { borderColor: t.line, backgroundColor: t.bg }]}>
      <TextInput
        value={draft}
        onChangeText={setDraft}
        placeholder="메시지"
        placeholderTextColor={t.sub}
        // 서버가 받는 길이까지만 — 넘으면 "다시 보내기"도 늘 실패한다
        maxLength={POLICY.conversation.messageMaxChars}
        style={[chatSurfaces.composerInput, styles.input, { color: t.ink }]}
        {...(Platform.OS === 'web' ? { rows: 1 } : {})}
        multiline
      />
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="보내기"
        disabled={!draft.trim()}
        onPress={send}
        style={[styles.send, { backgroundColor: draft.trim() ? t.ink : t.line }]}
      >
        <Ionicons name="arrow-up" size={18} color={draft.trim() ? t.onInk : t.sub} />
      </Pressable>
    </View>
  );
  const menu = menuOpen ? (
    <>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel="메뉴 닫기"
        onPress={() => setMenuOpen(false)}
        style={StyleSheet.absoluteFill}
      />
      <View style={[styles.menu, { backgroundColor: t.bg }]}>
        {!connection.ended && <MenuItem label="약속 보내기" onPress={() => {
          setMenuOpen(false);
          router.push({ pathname: '/chat/meeting/[id]', params: { id: connection.id } });
        }} />}
        <MenuItem label="대화방 설정" onPress={() => {
          setMenuOpen(false);
          router.push('/galpi/chat-settings');
        }} />
        {!connection.ended && <MenuItem
          label="정중히 끝내기"
          onPress={() => {
            setMenuOpen(false);
            router.push({ pathname: '/chat/end/[id]', params: { id } });
          }}
        />}
        <MenuItem label="신고하기" onPress={() => {
          setMenuOpen(false);
          router.push({ pathname: '/report', params: { previewRoom: id } });
        }} />
        <MenuItem label="차단하기" onPress={() => {
          setMenuOpen(false);
          router.push({ pathname: '/my/safety', params: { roomId: connection.id } });
        }} />
      </View>
    </>
  ) : null;

  return (
    <ChatRoomLayout background={colors.background} header={header} notices={notice} bottom={bottom} menu={menu} scrollRef={scrollRef} messageCount={messageCount}>
      {/* 대화방 첫 장은 소개 편지 (서비스 구성 위계 설계, 운영자 화면 검토 2026-12-11). 연결이 끝나면 닫힌다 */}
      {firstLetter && <FirstLetterReader style={[styles.firstPage, { backgroundColor: t.bg }]}
        letter={{ text: firstLetter, recipient: userName, portraitUri: profile?.photoUri ?? undefined }} />}
      <Text style={[styles.notice, { color: t.sub }]}>두 분만의 대화예요. 갈피는 읽지 않아요.</Text>
      <FirstReplyNotice room={connection} letter={letter} />
      {connection.messages.map((message, index, messages) => {
        const previous = messages[index - 1];
        const dateChip = <ChatDateChip at={message.at} previousAt={previous?.at} />;
        if (message.from === 'system') {
          const day = new Date(message.at).toDateString();
          if (previous?.from === 'system' && new Date(previous.at).toDateString() === day) return null;
          const notices = [message];
          for (let i = index + 1; i < messages.length; i++) {
            const next = messages[i];
            if (next.from !== 'system' || new Date(next.at).toDateString() !== day) break;
            notices.push(next);
          }
          return <Fragment key={message.id}>
            {dateChip}
            <View style={styles.statusGroup}>
              {notices.map(notice => <Text key={notice.id} style={[styles.statusLine, { color: t.sub }]}>{notice.text}</Text>)}
            </View>
          </Fragment>;
        }
        const mine = message.from === 'me';
        const canAnswer = !connection.ended && canAnswerMeeting(message, now);
        const canEdit = !connection.ended && canEditSentMeeting(message, now);
        const next = messages[index + 1];
        const minute = message.at.slice(0, 16);
        const startsGroup = previous?.from !== message.from || previous.at.slice(0, 16) !== minute
          || !!previous.meetingProposal || !!message.meetingProposal;
        const endsGroup = next?.from !== message.from || next.at.slice(0, 16) !== minute
          || !!next.meetingProposal || !!message.meetingProposal;
        const shape = chatBubbleShape(mine, startsGroup);
        return (
          <Fragment key={message.id}>
            {dateChip}
            <View style={[styles.messageRow, startsGroup ? chatSurfaces.messageGroupStart : chatSurfaces.messageContinuation]}>
              {!mine && <View style={styles.avatarSlot}>
                {startsGroup && <ChatAvatar uri={photoUri} name={connection.name} size={38} onPress={profile ? () => router.push(`/friend/${id}`) : undefined} />}
              </View>}
              <View style={[styles.messageColumn, mine && styles.mineColumn]}>
                {!mine && startsGroup && <Text style={[TYPE.action, { color: t.ink }]}>{connection.name}</Text>}
                <View style={[styles.bubbleRow, mine && styles.mineBubbleRow]}>
                  {message.meetingProposal ? <ProposalCard proposal={message.meetingProposal} style={[shape, { width: cardWidth, flexShrink: 1 }]}
                    onDetails={message.meetingProposal.status === 'confirmed' && !connection.ended && Date.parse(message.meetingProposal.when) > +now ? () => openDetails(message.id) : undefined}
                    onAccept={canAnswer ? () => void answerCard(message.id, acceptOn) : undefined}
                    onDecline={canAnswer ? () => void answerCard(message.id, declineOn) : undefined}
                    onChange={canAnswer || canEdit ? () => router.push({ pathname: '/chat/meeting/[id]',
                      params: canEdit ? { id, edit: message.id } : { id, replyTo: message.id } }) : undefined}
                  /> : <Text style={[styles.bubble, mine
                    ? { backgroundColor: colors.outgoing, color: colors.outgoingText }
                    : { backgroundColor: colors.incoming, color: colors.incomingText },
                    shape]}>
                    {message.text}
                  </Text>}
                  {endsGroup && !message.sending && !message.failed && <Text style={[styles.timestamp, { color: t.sub }]}>{messageTime.format(new Date(message.at))}</Text>}
                </View>
                {cardFailure?.id === message.id && <Text style={[TYPE.caption, { color: t.sub }]} accessibilityLiveRegion="polite">{cardFailure.text}</Text>}
                {message.sending && <Text style={[TYPE.caption, { color: t.sub }]} accessibilityLiveRegion="polite">보내는 중</Text>}
                {message.failed && <View style={styles.retryLine}>
                  <Text style={[TYPE.caption, { color: t.sub }]} accessibilityLiveRegion="polite">전송 실패</Text>
                  {!connection.ended && <Pressable accessibilityRole="button" accessibilityLabel="다시 보내기" style={styles.retryButton}
                    onPress={() => void sendRoomMessage(connection.id, message.text, message.clientId)}>
                    <Ionicons name="refresh" size={15} color={t.ink} />
                    <Text style={[TYPE.action, { color: t.ink }]}>다시 보내기</Text>
                  </Pressable>}
                </View>}
              </View>
            </View>
          </Fragment>
        );
      })}
      <FadeCheckCard room={connection} />
    </ChatRoomLayout>
  );
}

const styles = StyleSheet.create({
  pinned: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, paddingHorizontal: SPACE.l, paddingVertical: SPACE.s },
  flex: { flex: 1 },
  headerLeft: { flex: 1, minWidth: 0, marginStart: -SPACE.m, flexDirection: 'row', alignItems: 'center' },
  headerBack: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  headerPerson: { minHeight: 44, flexShrink: 1, flexDirection: 'row', alignItems: 'center', gap: 10 },
  roomName: { ...TYPE.body, fontWeight: '700', flexShrink: 1 },
  menu: { position: 'absolute', right: SPACE.m, top: SPACE.xs, zIndex: 10, borderRadius: RADIUS.l, paddingVertical: SPACE.s, minWidth: 180, overflow: 'hidden',
    shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: 4 }, elevation: 6 },
  menuItem: { minHeight: 48, justifyContent: 'center', paddingHorizontal: SPACE.lx },
  notice: { ...TYPE.caption, textAlign: 'center', paddingVertical: SPACE.s },
  firstPage: { borderTopWidth: 0, borderRadius: RADIUS.card, paddingHorizontal: SPACE.l, marginTop: SPACE.xs },
  statusGroup: { alignSelf: 'stretch', marginTop: SPACE.l, marginBottom: SPACE.s, paddingHorizontal: SPACE.m, gap: SPACE.xs },
  statusLine: { ...TYPE.caption, textAlign: 'center' },
  messageRow: { flexDirection: 'row', gap: SPACE.s },
  avatarSlot: { width: 38 },
  messageColumn: { flex: 1, alignItems: 'flex-start', gap: SPACE.xs },
  mineColumn: { alignItems: 'flex-end' },
  bubbleRow: { flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.xs, maxWidth: '100%' },
  mineBubbleRow: { flexDirection: 'row-reverse' },
  timestamp: { ...TYPE.caption, flexShrink: 0 },
  bubble: { ...TYPE.body, flexShrink: 1, maxWidth: '80%', paddingVertical: SPACE.s, paddingHorizontal: SPACE.m, overflow: 'hidden' },
  ended: { ...TYPE.supporting, textAlign: 'center', padding: SPACE.m },
  politeEnd: { marginHorizontal: SPACE.l, marginTop: SPACE.m, padding: SPACE.l, gap: SPACE.xs, borderRadius: RADIUS.card },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end', gap: SPACE.xs, padding: SPACE.s },
  input: { minHeight: 40, borderRadius: 20, paddingHorizontal: SPACE.m, paddingVertical: SPACE.s },
  send: { width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  retryLine: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  retryButton: { minHeight: 32, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
});
