/**
 * @screen B1~B4 인터뷰, C2 매일 대화, D2 넘긴 이유(이어서), F2 만난 뒤 — 갈피 대화방
 * 앱 IA v2 3.5. 대화 탭 맨 위 고정, 친구 탭·알림·중요한 일 카드에서도 들어온다.
 * 답을 기다리는 편지는 위에 공지로 고정한다.
 */
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState, Platform, Pressable, ScrollView, StyleSheet, View, type TextInput as RNTextInput } from 'react-native';
import { ChatRoomLayout, chatSurfaces, useChatBubbleWidth } from '../../components/ChatRoomLayout';
import { Text, TextInput } from '../../components/AppText';
import { ChatAnnouncement } from '../../components/ChatAnnouncement';
import { roomAnnouncements } from '../../domain/chat-announcements';
import { GalpiMessageView } from '../../components/GalpiMessageView';
import { GalpiQuickReplies, GalpiSkip, GalpiWriting } from '../../components/GalpiQuickReplies';
import { openQuickReply, skipOffered } from '../../domain/galpi-quick-reply';
import { GALPI_SKIP_TEXT } from '@prologue/shared';
import { LetterTasteComposer, LetterTastePrompt } from '../../components/LetterTasteCorrection';
import { editableTasteReason } from '../../domain/letter-taste';
import { IntroductionRequestRow, LaunchProgressRow, NoShowNoticeRow } from '../../components/IntroductionRequestRow';
import { IconButton } from '../../components/ui';
import { pinnedLetter } from '../../domain/letters';
import { timeLeftLabel } from '../../domain/time';
import { canEditOwnLetter } from '../../domain/own-letter-stories';
import { galpiEntryMessage, isRowInView, unreadGalpiMessages, visibleGalpiMessages } from '../../domain/galpi-read';
import { trialFollowupAt, useAppStore } from '../../state/app-store';
import { freeAnswer, galpiChatMode } from '../../domain/galpi-access';
import { GALPI_FAILURE_ACTION, GALPI_FAILURE_TEXT, GALPI_POLL_MS, latestServerId, retryable, type GalpiFailure } from '../../domain/galpi-sync';
import { answerOnGalpiServer, galpiUsesServer, openGalpi, pollGalpi, sendToGalpiServer, skipOnGalpiServer } from '../../lib/galpi-server';
import { gathering } from '../../domain/launch';
import { POLICY } from '@prologue/shared/policy';
import { TYPE, SPACE } from '../../theme/tokens';
import { ThemeContext, useTheme } from '../../theme/use-theme';
import { useChatTheme } from '../../state/chat-theme';
import type { ChatColors, NoticeColors } from '../../theme/chat-colors';
import { chatPalettePreview } from '../../mock/chat-palette-preview';
import { ChatStationery } from '../../mock/ChatStationery';

export default function GalpiChatScreen() {
  const { preview, palette, message } = useLocalSearchParams<{ preview?: string; palette?: string; message?: string }>();
  const savedTheme = useChatTheme(s => s.theme);
  const sample = __DEV__ && Platform.OS === 'web' && preview === 'home-after-greeting'
    ? chatPalettePreview(palette) : undefined;
  return <ThemeContext.Provider value={sample?.ui ?? savedTheme.ui}>
    <GalpiChat key={message ?? 'unread'} colors={sample?.bubbles ?? savedTheme.colors} noticeColors={sample?.notice ?? savedTheme.notice}
      ruling={sample?.ruling} />
  </ThemeContext.Provider>;
}

function GalpiChat({ colors, noticeColors, ruling }: {
  colors: ChatColors; noticeColors: NoticeColors; ruling?: string;
}) {
  const t = useTheme();
  const maxBubbleWidth = useChatBubbleWidth();
  const router = useRouter();
  const galpiMessages = useAppStore(s => s.galpiMessages);
  const letters = useAppStore(s => s.letters);
  const connections = useAppStore(s => s.connections);
  const ownStories = useAppStore(s => s.ownLetterStories);
  const [clock, setClock] = useState(Date.now);
  const delivered = useMemo(() => visibleGalpiMessages({ galpiMessages, letters, connections }, new Date(clock)),
    [galpiMessages, letters, connections, clock]);
  useEffect(() => {
    const deadlines = letters.filter(l => ['choosing', 'open', 'sharingRequested', 'profileOpen', 'acceptedWaiting'].includes(l.status))
      .map(l => Date.parse(l.expiresAt)).filter(at => at > clock);
    if (!deadlines.length) return;
    const timer = setTimeout(() => setClock(Date.now()), Math.min(2_147_483_647, Math.max(0, Math.min(...deadlines) - Date.now())));
    return () => clearTimeout(timer);
  }, [letters, clock]);
  const failed = useAppStore(s => s.failedGalpiReplies);
  const messages = useMemo(() => {
    if (!failed.length) return delivered;
    const rows = [...delivered];
    for (const item of failed) {
      const i = rows.findIndex(message => message.at > item.at);
      rows.splice(i < 0 ? rows.length : i, 0, item);
    }
    return rows;
  }, [delivered, failed]);
  const access = useAppStore(s => s.galpiChatAccess);
  // 무료는 갈피가 물을 때만 짧게 답한다 (컨셉 v2 5.2)
  const mode = useAppStore(s => galpiChatMode(s, new Date()));
  const trialEndsAt = useAppStore(s => s.trialEndsAt);
  const roomNotices = useAppStore(s => s.galpiAnnouncements);
  const beforeLaunch = useAppStore(s => gathering(s));
  const refreshTrialAccess = useAppStore(s => s.refreshTrialAccess);
  useEffect(() => {
    if (access !== 'trial' || trialEndsAt === null) return;
    const followup = trialFollowupAt(trialEndsAt);
    const next = Date.now() < followup ? followup : trialEndsAt;
    const timeout = setTimeout(refreshTrialAccess, Math.max(0, next - Date.now()));
    return () => clearTimeout(timeout);
  }, [access, trialEndsAt, refreshTrialAccess]);
  const noticeShown = useAppStore(s => s.membershipNoticeShown);
  const showNotice = useAppStore(s => s.showMembershipNotice);
  const firstRunDone = useAppStore((s) => s.firstRunDone);
  const startFirstRun = useAppStore((s) => s.startFirstRun);
  const openGalpiChat = useAppStore((s) => s.openGalpiChat);
  const sendToGalpi = useAppStore((s) => s.sendToGalpi);
  const showServerGalpi = useAppStore(s => s.showServerGalpi);
  const addServerGalpi = useAppStore(s => s.addServerGalpi);
  const queueGalpiReply = useAppStore(s => s.queueGalpiReply);
  const settleGalpiReply = useAppStore(s => s.settleGalpiReply);
  const markGalpiRead = useAppStore((s) => s.markGalpiRead);
  const storedInput = useAppStore(s => s.galpiInput);
  const setGalpiInput = useAppStore(s => s.setGalpiInput);
  const answerQuickReply = useAppStore(s => s.answerGalpiQuickReply);
  const markQuickReply = useAppStore(s => s.markGalpiQuickReply);
  const draft = useAppStore(s => s.galpiDraft);
  const setDraft = useAppStore(s => s.setGalpiDraft);
  const scrollRef = useRef<ScrollView>(null);
  const { message: targetId, preview, letterDesign, tasteLetter } = useLocalSearchParams<{
    message?: string; preview?: string; letterDesign?: string; tasteLetter?: string;
  }>();
  const tasteLetterId = typeof tasteLetter === 'string' ? tasteLetter : undefined;
  const tasteReason = tasteLetterId ? editableTasteReason(letters.find(l => l.id === tasteLetterId),
    connections.some(c => c.letterId === tasteLetterId && c.ended), new Date(clock)) : undefined;
  const letterConcept = __DEV__ && preview === 'chat-letter' &&
    (letterDesign === 'seal' || letterDesign === 'postcard' || letterDesign === 'book') ? letterDesign : undefined;
  const [entryMessageY, setEntryMessageY] = useState<number | null>(null);
  const [firstUnread] = useState(() => galpiEntryMessage(useAppStore.getState())?.id);
  const entryId = tasteLetterId ? undefined : targetId ?? firstUnread;
  const hasTarget = !!entryId && messages.some(m => m.id === entryId);
  const rows = useRef(new Map<string, { y: number; height: number }>());
  const viewport = useRef<{ top: number; bottom: number } | null>(null);
  const focused = useRef(false);
  const nextFrame = useRef<number | null>(null);
  const checkVisible = useCallback(() => {
    if (!focused.current || nextFrame.current !== null) return;
    nextFrame.current = requestAnimationFrame(() => {
      nextFrame.current = null;
      const window = viewport.current;
      if (!window || !focused.current || AppState.currentState === 'background' || AppState.currentState === 'inactive') return;
      const ids = unreadGalpiMessages(useAppStore.getState()).filter(message => {
        const row = rows.current.get(message.id);
        return row && isRowInView(row, window.top, window.bottom);
      }).map(message => message.id);
      if (ids.length) markGalpiRead(ids);
    });
  }, [markGalpiRead]);
  const onVisibleWindow = useCallback((top: number, bottom: number) => {
    viewport.current = { top, bottom };
    checkVisible();
  }, [checkVisible]);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    setClock(Date.now());
    useAppStore.getState().refreshShopAccess();
    refreshTrialAccess();
    checkVisible();
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') {
        setClock(Date.now());
        useAppStore.getState().refreshShopAccess();
        refreshTrialAccess();
        checkVisible();
      }
    });
    return () => {
      focused.current = false;
      subscription.remove();
      if (nextFrame.current !== null) cancelAnimationFrame(nextFrame.current);
      nextFrame.current = null;
    };
  }, [refreshTrialAccess, checkVisible]));

  // 로그인했으면 갈피 서버와 잇는다. 미리보기·로그인 전은 앱 안의 예시 대사로 돈다
  const [source, setSource] = useState<'checking' | 'mock' | 'server'>(preview || tasteLetterId ? 'mock' : 'checking');
  const [entryFailure, setEntryFailure] = useState<GalpiFailure | null>(null);
  // 갈피가 답을 적고 있다 — 서버가 텀 뒤에 답을 만든다. 그동안 표시하고 답을 가져온다 (에이전트 설계 7.3·7.4)
  const [writing, setWriting] = useState(() => __DEV__ && preview === 'galpi-writing');
  const [opening, setOpening] = useState(0);
  // 지금 말할 수 있는지 — 서버에 이어지면 서버가 정한다(에이전트 설계 9장). 처음 받기 전에는 열어 두고 서버가 지킨다
  const galpiInput = source === 'server' ? (storedInput ?? 'free') : storedInput;
  // 버튼 답이 닿지 못한 질문 — 버튼을 다시 열고 그 아래에 까닭을 보인다
  const [answerFailure, setAnswerFailure] = useState<{ id: string; reason: GalpiFailure } | null>(null);
  const inputRef = useRef<RNTextInput>(null);
  // 건너뛰기로 보낸 말 — 다시 보낼 때도 건너뛰기로 보낸다
  const skippedIds = useRef(new Set<string>());
  useEffect(() => {
    if (source !== 'checking') return;
    let live = true;
    void galpiUsesServer().then(server => { if (live) setSource(server ? 'server' : 'mock'); });
    return () => { live = false; };
  }, [source]);
  // 첫 만남 — 처음이면 첫 인사가 생기고, 이미 만났으면 최근 대화를 이어서 본다
  useEffect(() => {
    if (source !== 'server') return;
    let live = true;
    setEntryFailure(null);
    void openGalpi().then(result => {
      if (!live) return;
      if (result.kind === 'ok') {
        showServerGalpi(result.messages);
        setWriting(!!result.writing);
        if (result.input) setGalpiInput(result.input);
      } else setEntryFailure(result.reason);
    });
    return () => { live = false; };
  }, [source, opening, showServerGalpi, setGalpiInput]);
  // 쓰는 중인 동안 마지막으로 받은 말 뒤를 가져온다. 대화방을 떠나면 멈춘다. 가져오기가 실패하면 다음 차례에 다시 본다
  useEffect(() => {
    if (source !== 'server' || !writing) return;
    let live = true;
    const timer = setInterval(() => {
      const after = latestServerId(useAppStore.getState().galpiMessages);
      if (!after) return;
      void pollGalpi(after).then(result => {
        if (!live || result.kind !== 'ok') return;
        addServerGalpi(result.messages);
        if (result.input) setGalpiInput(result.input);
        if (result.messages.length) requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
        if (result.writing === false) setWriting(false);
      });
    }, GALPI_POLL_MS);
    return () => { live = false; clearInterval(timer); };
  }, [source, writing, addServerGalpi, setGalpiInput]);

  // 어느 입구로 들어와도 같은 대화 — 갈피가 먼저 건넬 말이 있으면 그 말에 바로 답하는 상태로 열린다 (앱 IA 3.5)
  useEffect(() => {
    if (tasteLetterId || source !== 'mock') return;
    if (!firstRunDone) startFirstRun();
    else openGalpiChat();
  }, [source, firstRunDone, startFirstRun, openGalpiChat, tasteLetterId]);

  const now = new Date();
  const pending = pinnedLetter(letters, now);
  const announcements = roomAnnouncements(roomNotices, access, trialEndsAt, beforeLaunch, galpiMessages.some(m => m.from === 'me'));

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else if (tasteLetterId) router.replace({ pathname: '/letter/[id]', params: { id: tasteLetterId } });
    else router.replace('/friends');
  };
  const openProfile = () => router.push('/galpi/room');
  const sendToServer = async (text: string, retryId?: string, skipped = !!retryId && skippedIds.current.has(retryId)) => {
    // 서버가 입력 상태를 주면 그것을 따른다(에이전트 설계 9장). 없으면 옛 규칙 — 무료는 갈피가 물을 때만 짧게 (컨셉 v2 5.2)
    if (galpiInput === 'closed' || (galpiInput === null && mode === 'listen')) return galpiInput === null ? showNotice() : undefined;
    const id = queueGalpiReply(retryId ? text : galpiInput === null && mode === 'answer' ? freeAnswer(text) : text.trim(), retryId);
    if (skipped) skippedIds.current.add(id);
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
    const sent = useAppStore.getState().failedGalpiReplies.find(reply => reply.id === id);
    // 보내는 중인 말의 id 를 중복 방지 번호로 쓴다 — 다시 보내기도 같은 id 라 서버에 한 번만 남는다
    const result = skipped ? await skipOnGalpiServer(id) : await sendToGalpiServer(sent?.text ?? text, id);
    settleGalpiReply(id, result);
    if (result.kind === 'ok' && result.writing) setWriting(true);
    if (result.kind === 'ok' && result.input) setGalpiInput(result.input);
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  };
  const inputLabel = galpiInput === 'reply_only' || (galpiInput === null && mode === 'answer') ? '갈피에게 답하기' : '갈피에게 말하기';
  const buttons = source !== 'checking';
  const scrollToEnd = () => requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  // "직접 말할래요"는 버튼만 닫고 입력창을 연다
  const answerAndScroll = async (id: string, key: string) => {
    setAnswerFailure(null);
    if (key === 'own') inputRef.current?.focus();
    if (source !== 'server') { answerQuickReply(id, key); scrollToEnd(); return; }
    markQuickReply(id, key);
    const result = await answerOnGalpiServer(id, key);
    // 기다리는 사이 계정이 바뀌었으면(그 질문이 지워졌으면) 늦게 온 결과를 넣지 않는다
    if (!useAppStore.getState().galpiMessages.some(m => m.id === id)) return;
    if (result.kind === 'failed') {
      markQuickReply(id, null);
      setAnswerFailure({ id, reason: result.reason });
      return;
    }
    addServerGalpi(result.messages);
    if (result.writing) setWriting(true);
    if (result.input) setGalpiInput(result.input);
    scrollToEnd();
  };
  const skip = () => {
    if (source === 'server') return void sendToServer(GALPI_SKIP_TEXT, undefined, true);
    sendToGalpi(GALPI_SKIP_TEXT, { skipped: true });
    scrollToEnd();
  };
  const send = (text: string, retryId?: string) => {
    if (!text.trim() || source === 'checking') return;
    useAppStore.getState().refreshShopAccess();
    if (source === 'server') return void sendToServer(text, retryId);
    const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
    sendToGalpi(text, { retryId, offline });
    requestAnimationFrame(() => scrollRef.current?.scrollToEnd({ animated: true }));
  };

  const header = <>
    <IconButton name="chevron-back" label="뒤로" edge="left" onPress={goBack} />
    <Text accessibilityRole="header" style={[TYPE.heading, styles.flex, { color: t.ink }]}>갈피</Text>
    <IconButton name="settings-outline" size={24} label="대화방 설정" edge="right" onPress={() => router.navigate('/galpi/chat-settings')} />
  </>;
  const notices = <>
    <ChatAnnouncement notices={announcements} colors={noticeColors} />
    {pending ? (
      <Pressable
        accessibilityRole="button"
        onPress={() => router.push(`/letter/${pending.id}`)}
        style={[chatSurfaces.notice, styles.notice, { backgroundColor: t.bg }]}
      >
        {/* 고정 표시는 갈피의 코랄 책갈피 */}
        <Ionicons name="bookmark" size={14} color={t.mark} />
        {/* 한 줄로 — 정확한 마감 시각은 편지 화면에 있다 (운영자 화면 검토 2026-12-10) */}
        <Text numberOfLines={1} style={[styles.noticeText, styles.flex, { color: t.ink }]}>
          {pending.status === 'sharingRequested' ? '프로필 공개 동의 대기 중' : pending.status === 'profileOpen' ? '두 분의 프로필이 공개됐어요' : pending.status === 'acceptedWaiting' ? '답을 기다리는 편지' : '편지가 왔어요'} · {timeLeftLabel(new Date(pending.expiresAt), now)}
        </Text>
        <Ionicons name="chevron-forward" size={16} color={t.sub} />
      </Pressable>
    ) : null}
  </>;
  const composer = (
    <View
      style={[chatSurfaces.composer, styles.composer, { backgroundColor: t.bg, borderColor: t.line }]}
    >
      <NoShowNoticeRow />
      <LaunchProgressRow />
      <IntroductionRequestRow />
      {galpiInput === 'reply_only' && <Text style={[TYPE.caption, styles.inputHint, { color: t.sub }]}>오늘은 갈피가 꺼낸 이야기에 답할 수 있어요</Text>}
      <View style={styles.inputRow}>
        {galpiInput === 'closed' ? (
          <View style={styles.lockedInput} accessibilityLiveRegion="polite">
            {/* 오늘 다 찬 까닭은 갈피가 대화에서 말한다(GALPI_COPY.dailyLimitClose) — 입력창은 언제 열리는지만 */}
            <Text style={[TYPE.supporting, styles.flex, { color: t.sub }]}>내일 다시 말을 걸 수 있어요</Text>
          </View>
        ) : galpiInput === null && mode === 'listen' && !draft ? (
          <Pressable accessibilityRole="button" accessibilityLabel="갈피가 물어볼 때 답할 수 있어요. 안내 보기"
            onPress={() => { showNotice(); scrollRef.current?.scrollToEnd({ animated: true }); }}
            style={styles.lockedInput}>
            <Text style={[TYPE.body, { color: t.sub }]}>갈피가 물어볼 때 여기서 답할 수 있어요</Text>
            <Ionicons name="information-circle-outline" size={18} color={t.sub} />
          </Pressable>
        ) : (
          <>
            <TextInput
              ref={inputRef}
              value={draft}
              onChangeText={setDraft}
              placeholder={inputLabel}
              accessibilityLabel={inputLabel}
              maxLength={galpiInput === null && mode === 'answer' ? POLICY.galpi.freeAnswerMaxChars : undefined}
              placeholderTextColor={t.sub}
              style={[chatSurfaces.composerInput, styles.input, { color: t.ink }]}
              {...(Platform.OS === 'web' ? { rows: 1 } : {})}
              multiline
            />
            <Pressable accessibilityRole="button" accessibilityLabel="보내기" disabled={!draft.trim()}
              onPress={() => send(draft)} style={styles.sendTarget}>
              <View style={[styles.send, { backgroundColor: draft.trim() ? t.mark : t.line }]}>
                <Ionicons name="arrow-up" size={18} color={draft.trim() ? t.onMark : t.sub} />
              </View>
            </Pressable>
          </>
        )}
      </View>
    </View>
  );

  return (
    <ChatRoomLayout background={colors.background} wallpaper={ruling && <ChatStationery ruling={ruling} />}
      header={header} notices={tasteLetterId ? undefined : notices}
      bottom={tasteLetterId ? <LetterTasteComposer key={tasteLetterId} letterId={tasteLetterId} available={!!tasteReason} onReturn={goBack} /> : composer}
      scrollRef={scrollRef} messageCount={messages.length}
      entryMessageY={hasTarget ? entryMessageY : undefined} onVisibleWindow={onVisibleWindow}>
      <Text style={[styles.disclosure, { color: t.sub }]}>
        갈피는 AI예요. 대화 원문은 상대에게 보이지 않아요. 대화에서 나온 이야기는 내가 확인한 문장만 소개 편지에 담겨요.
      </Text>
      {entryFailure && <View style={styles.entryFailure}>
        <Text style={[TYPE.supporting, styles.center, { color: t.sub }]} accessibilityLiveRegion="polite">{GALPI_FAILURE_TEXT[entryFailure]}</Text>
        <FailureAction reason={entryFailure} onRetry={() => setOpening(n => n + 1)} />
      </View>}
      {messages.map((m, i) => {
        const letterId = 'letterId' in m ? m.letterId : m.kind === 'text' ? m.followsLetterId : undefined;
        const letter = letterId ? letters.find(l => l.id === letterId) : undefined;
        const hasSuggestedStory = m.kind === 'letter' && letter && canEditOwnLetter({ connections }, letter, now)
          && ownStories?.[letter.id]?.some(story => story.state === 'suggested');
        const row = <GalpiMessageView
          key={m.id}
          message={m}
          maxBubbleWidth={maxBubbleWidth}
          colors={colors}
          previous={messages[i - 1]}
          next={messages[i + 1]}
          onProfile={openProfile}
          letter={letter}
          isFirstLetter={m.kind === 'letter' && m.letterId === letters[0]?.id}
          letterConcept={letterConcept}
          connectionEnded={!!letterId && connections.some(c => c.letterId === letterId && c.ended)}
          now={now}
          onOpenLetter={(id) => router.push(`/letter/${id}`)}
          onOpenLightIntro={() => router.push('/light-intro')}
        />;
        const failedReply = failed.find(reply => reply.id === m.id);
        return <View key={m.id} onLayout={e => {
          const { y, height } = e.nativeEvent.layout;
          rows.current.set(m.id, { y, height });
          if (m.id === entryId) setEntryMessageY(y);
          checkVisible();
        }}>
          {row}
          {buttons && openQuickReply(m) && <GalpiQuickReplies reply={openQuickReply(m)!} width={maxBubbleWidth}
            onAnswer={key => void answerAndScroll(m.id, key)} />}
          {answerFailure?.id === m.id && <View style={styles.answerFailure}>
            <Text style={[TYPE.caption, { color: t.sub }]} accessibilityLiveRegion="polite">{GALPI_FAILURE_TEXT[answerFailure.reason]}</Text>
            <FailureAction reason={answerFailure.reason} />
          </View>}
          {hasSuggestedStory && <Pressable accessibilityRole="button" style={styles.storyLink}
            onPress={() => router.push({ pathname: '/me/letter-stories/[id]', params: { id: letter.id } })}>
            <Ionicons name="reader-outline" size={16} color={t.ink} />
            <Text style={[TYPE.action, { color: t.ink }]}>이번 편지에 담을 내 이야기 확인</Text>
            <Ionicons name="chevron-forward" size={15} color={t.ink} />
          </Pressable>}
          {failedReply?.sending ? <View style={styles.retryLine}>
            <Text style={[TYPE.caption, { color: t.sub }]} accessibilityLiveRegion="polite">보내는 중</Text>
          </View> : failedReply && <View style={styles.failedReply}>
            {failedReply.reason && failedReply.reason !== 'failed' && <Text style={[TYPE.caption, { color: t.sub }]}>
              {GALPI_FAILURE_TEXT[failedReply.reason]}
            </Text>}
            <View style={styles.retryLine}>
              <Text style={[TYPE.caption, { color: t.sub }]} accessibilityLiveRegion="polite">전송 실패</Text>
              {!failedReply.reason || retryable(failedReply.reason)
                ? <Pressable accessibilityRole="button" accessibilityLabel="다시 보내기" style={styles.retryButton}
                  onPress={() => send(failedReply.text, failedReply.id)}>
                  <Ionicons name="refresh" size={15} color={t.ink} />
                  <Text style={[TYPE.action, { color: t.ink }]}>다시 보내기</Text>
                </Pressable>
                : <FailureAction reason={failedReply.reason} />}
            </View>
          </View>}
        </View>;
      })}
      {buttons && !tasteLetterId && skipOffered(messages, { writing, input: galpiInput ?? (mode === 'listen' ? 'closed' : 'free') }) && <GalpiSkip label={GALPI_SKIP_TEXT} onPress={skip} />}
      {writing && <GalpiWriting />}
      {tasteReason && <LetterTastePrompt reason={tasteReason} colors={colors} />}
      {!tasteLetterId && galpiInput === null && mode === 'listen' && noticeShown ? (
        <View style={[styles.infoBubble, chatSurfaces.bubble, { width: maxBubbleWidth, backgroundColor: colors.incoming }]}>
          <Text style={[TYPE.caption, { color: t.sub }]}>갈피와 대화하는 방법</Text>
          <Text style={[TYPE.supporting, { color: t.sub }]}>지금은 갈피가 먼저 물어볼 때 짧게 답할 수 있어요. 소개 편지는 그대로 받아요. 멤버십이나 7일 체험 중에는 언제든 먼저 말을 걸 수 있어요.</Text>
          <Pressable accessibilityRole="button" onPress={() => router.push('/shop/membership')} style={styles.infoLink}>
            <Text style={[TYPE.label, { color: t.ink }]}>멤버십 보기 ›</Text>
          </Pressable>
        </View>
      ) : null}
    </ChatRoomLayout>
  );
}

/** 실패를 풀러 가는 버튼 — 로그인·본인인증은 그 화면으로, 다시 시도로 풀리는 실패는 다시 시도 */
function FailureAction({ reason, onRetry }: { reason: GalpiFailure; onRetry?: () => void }) {
  const t = useTheme();
  const router = useRouter();
  const action = GALPI_FAILURE_ACTION[reason];
  if (action) return <Pressable accessibilityRole="button" style={styles.retryButton} onPress={() => router.push(action.href)}>
    <Text style={[TYPE.action, { color: t.ink }]}>{action.label} ›</Text>
  </Pressable>;
  if (!onRetry || !retryable(reason)) return null;
  return <Pressable accessibilityRole="button" style={styles.retryButton} onPress={onRetry}>
    <Ionicons name="refresh" size={15} color={t.ink} />
    <Text style={[TYPE.action, { color: t.ink }]}>다시 시도</Text>
  </Pressable>;
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  entryFailure: { alignItems: 'center', gap: SPACE.xs, marginTop: SPACE.l },
  failedReply: { alignItems: 'flex-end' },
  answerFailure: { marginLeft: 44, marginTop: SPACE.xs, gap: SPACE.xs, alignItems: 'flex-start' },
  storyLink: { alignSelf: 'flex-start', minHeight: 44, marginLeft: 44, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  retryLine: { flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-end', gap: SPACE.s },
  inputHint: { paddingHorizontal: SPACE.s },
  retryButton: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  infoBubble: { alignSelf: 'flex-start', padding: SPACE.m, gap: SPACE.s, marginTop: SPACE.l },
  infoLink: { alignSelf: 'flex-start', justifyContent: 'center', minHeight: 44 },
  lockedInput: { flex: 1, minHeight: 44, paddingHorizontal: SPACE.m, borderRadius: 22, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  notice: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, minHeight: 44, paddingHorizontal: SPACE.l },
  noticeText: TYPE.supporting,
  disclosure: { ...TYPE.caption, textAlign: 'center', alignSelf: 'center', maxWidth: 320 },
  composer: { padding: SPACE.s, gap: SPACE.xs },
  inputRow: { flexDirection: 'row', alignItems: 'flex-end' },
  input: { minHeight: 44, paddingLeft: SPACE.s, paddingRight: SPACE.xs, paddingVertical: 10 },
  sendTarget: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  send: { width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
