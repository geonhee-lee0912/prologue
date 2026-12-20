import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image } from 'expo-image';
import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import { Feather } from '@expo/vector-icons';
import { AppState as NativeAppState, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { CountBadge } from '../../components/CountBadge';
import { ChatListRow } from '../../components/ChatListRow';
import { PersonChatRow } from '../../components/PersonChatRow';
import { findNewsQuestion, latestAnonymousReply, newsQuestions } from '../../mock/news-questions';
import { TasteCardView } from '../../components/TasteCardView';
import { localDateKey } from '../../domain/time';
import { GalpiAvatar } from '../../components/GalpiAvatar';
import { HomeBanner } from '../../components/HomeBanner';
import { HomeGuideCard } from '../../components/HomeGuideCard';
import { Screen } from '../../components/ui';
import { Photo } from '../../components/Photo';
import { buildChatList } from '../../domain/chat-list';
import { homeSections, initialHomeSection, type HomeSection } from '../../domain/home-sections';
import { galpiUsesServer } from '../../lib/galpi-server';
import { refreshGalpiHome } from '../../lib/galpi-home';
import type { GalpiRow as GalpiRowModel } from '../../domain/chat-list';
import { connectedFriendProfile } from '../../domain/letters';
import { useAppStore } from '../../state/app-store';
import { TYPE, SPACE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

const questionKeys = newsQuestions.map(q => 'question:' + q.id);
const liveAiFriends = [{ id: 'galpi', subtitle: '나를 알아가며 어울리는 사람을 소개해요' }] as const;

export default function FriendsTab() {
  const t = useTheme();
  const router = useRouter();
  const state = useAppStore();
  const params = useLocalSearchParams<{ section?: string; bannerPosition?: string; guideCard?: string; preview?: string }>();
  // 로그인한 사용자면 갈피 줄을 서버에서 가져오고 소식 칩을 숨긴다. 미리보기는 앱 안의 예시로 돈다 (설계 2026-12-20)
  const preview = __DEV__ && !!params.preview;
  const [source, setSource] = useState<'checking' | 'server' | 'mock'>(preview ? 'mock' : 'checking');
  useEffect(() => {
    if (preview) return;
    let live = true;
    void galpiUsesServer().then(server => { if (live) setSource(server ? 'server' : 'mock'); });
    return () => { live = false; };
  }, [preview]);
  const focused = useRef(false);
  const refresh = useCallback(() => { if (!preview) void refreshGalpiHome(); }, [preview]);
  useFocusEffect(useCallback(() => {
    focused.current = true;
    refresh();
    return () => { focused.current = false; };
  }, [refresh]));
  useEffect(() => {
    const foreground = NativeAppState.addEventListener('change', status => { if (status === 'active' && focused.current) refresh(); });
    return () => foreground.remove();
  }, [refresh]);
  const homeTabs = homeSections(source !== 'mock');
  const bannerBelowTabs = __DEV__ && params.bannerPosition === 'below-tabs';
  const [picked, setSection] = useState<HomeSection>(() => initialHomeSection(params.section, homeSections(false)));
  const section: HomeSection = homeTabs.includes(picked) ? picked : '대화';
  const chats = buildChatList(state);
  const today = localDateKey(new Date());
  const tasteCard = state.tasteCards.find(card => card.date === today);
  const friends = useMemo(() => state.connections.flatMap(connection => {
    const profile = connectedFriendProfile(connection, state.letters);
    return profile ? [{ id: connection.id, profile }] : [];
  }), [state.connections, state.letters]);
  const friendKeys = useMemo(() => [...liveAiFriends.map(ai => 'ai:' + ai.id), ...friends.map(f => 'person:' + f.id)], [friends]);
  const newsKeys = useMemo(() => tasteCard?.picked === null ? [...questionKeys, 'taste:' + tasteCard.id] : questionKeys, [tasteCard]);
  const markSeen = state.markHomeItemsSeen;
  useFocusEffect(useCallback(() => {
    if (section === '친구') markSeen('friends', friendKeys);
    if (section === '소식') markSeen('news', newsKeys);
  }, [section, markSeen, friendKeys, newsKeys]));
  const counts = {
    대화: chats.active.reduce((total, row) => total + row.unreadCount, chats.galpi.unreadCount),
    친구: friendKeys.filter(key => !state.seenHomeItems.friends.includes(key)).length,
    소식: newsKeys.filter(key => !state.seenHomeItems.news.includes(key)).length,
  };
  const introduction = state.signupProfile?.selfIntroduction?.trim();
  const galpiLastAt = state.galpiMessages[state.galpiMessages.length - 1]?.at ?? '';
  // 첫 인사 앞의 손 흔드는 표정은 세지 않는다 — 인사 한 통만 있을 때 홈에 펼쳐 보인다
  const greetingRows = state.galpiMessages.filter(message => message.kind !== 'emoticon');
  const firstMessage = greetingRows[0];
  const expandedGreeting = state.firstRunDone && !state.connections.length &&
    greetingRows.length === 1 && firstMessage.from === 'galpi' && firstMessage.kind === 'text'
    ? firstMessage.text : null;
  const threads = [
    ...chats.active.map(row => ({ kind: 'person' as const, lastAt: row.lastAt ?? '', row })),
    { kind: 'galpi' as const, lastAt: galpiLastAt },
  ].sort((a, b) => b.lastAt.localeCompare(a.lastAt));
  const guideQuestion = __DEV__ && params.guideCard === 'question' && !expandedGreeting &&
    !chats.galpi.event && chats.active.length === 0 && state.galpiMessages.some(message => message.from === 'me')
    ? findNewsQuestion('small-kindness') : undefined;

  return (
    <Screen edges={['top', 'bottom']}>
      <ScrollView style={styles.flex} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <Image source={require('../../assets/brand/prologue-wordmark-friendly.png')} accessibilityLabel="Prologue"
            contentFit="contain" style={styles.brand} />
          <View style={styles.headerActions}>
            <HomeAction icon="shopping-bag" label="상점" onPress={() => router.push('/shop')} />
            <HomeAction icon="settings" label="설정" onPress={() => router.push('/settings')} />
          </View>
        </View>

        <View style={styles.me}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${state.userName}, 내 소개 프로필 보기`}
            onPress={() => router.push('/me/profile')}
            style={styles.profileLink}
          >
            <View style={[styles.photoFrame, { borderColor: t.line }]}>
              <Photo uri={state.signupProfile?.photos[0] ?? null} name={state.userName} width={58} height={58} rounded={15} />
            </View>
            <View style={styles.flex}>
              <Text numberOfLines={1} style={[TYPE.heading, { color: t.ink }]}>{state.userName}</Text>
              {introduction ? <Text numberOfLines={1} style={[styles.meSub, { color: t.sub }]}>{introduction}</Text> : null}
            </View>
          </Pressable>
          <HomeAction icon="edit-2" label="내 프로필 수정"
            onPress={() => router.push({ pathname: '/me/write-profile', params: { mode: 'edit' } })} />
        </View>

        {!bannerBelowTabs && <HomeBanner />}
        <View accessibilityRole="tablist" style={[styles.tabs, bannerBelowTabs && styles.tabsBeforeBanner]}>
          {homeTabs.map(tab => (
            <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: section === tab }}
              accessibilityLabel={counts[tab] ? tab + ', ' + ({ 대화: '안 읽은 메시지', 친구: '새 친구', 소식: '새 소식' }[tab]) + ' ' + counts[tab] + (tab === '친구' ? '명' : '개') : tab}
              onPress={() => setSection(tab)} style={styles.chipTarget}>
              <View style={[styles.chip, { borderColor: section === tab ? t.ink : t.line, backgroundColor: section === tab ? t.ink : 'transparent' }]}>
                <Text style={[TYPE.action, { color: section === tab ? t.onInk : t.sub }]}>{tab}</Text>
                <CountBadge count={counts[tab]} compact />
              </View>
            </Pressable>
          ))}
        </View>
        {bannerBelowTabs && <View style={styles.bannerAfterTabs}><HomeBanner /></View>}
        {section === '대화' ? <>
          {expandedGreeting ? <FirstGreeting text={expandedGreeting} /> : threads.map((thread, index) => thread.kind === 'person'
            ? <PersonChatRow key={thread.row.id} row={thread.row} divider={index > 0} />
            : <GalpiRow key="galpi-chat" subtitle={chats.galpi.preview} event={chats.galpi.event} at={galpiLastAt}
                focusMessageId={chats.galpi.focusMessageId} unreadCount={chats.galpi.unreadCount} divider={index > 0} />)}
          {chats.past.length > 0 && <Pressable
            accessibilityRole="button"
            accessibilityLabel="지난 대화 목록 열기"
            onPress={() => router.push({ pathname: '/chats', params: { section: 'past' } })}
            style={[styles.friend, styles.history, { borderTopColor: t.line }]}
          >
            <View style={[styles.unknownAvatar, { backgroundColor: t.fill }]}>
              <Feather name="clock" size={22} color={t.sub} />
            </View>
            <Text style={[styles.flex, TYPE.label, { color: t.ink }]}>지난 대화</Text>
            <Feather name="chevron-right" size={16} color={t.sub} />
          </Pressable>}
        </> : null}
        {section === '친구' && <>
          {liveAiFriends.map(ai => <GalpiRow key={ai.id} friend subtitle={ai.subtitle} />)}
          {friends.map(({ id, profile }) => {
            return (
              <Pressable key={id} style={styles.friend} accessibilityRole="button"
                accessibilityLabel={`${profile.name} 님 소개 프로필 보기`}
                onPress={() => router.push(`/friend/${id}`)}>
                <Photo uri={profile.photoUri} name={profile.name} width={46} height={46} rounded={12} />
                <View style={styles.friendContent}>
                  <Text style={[TYPE.label, { color: t.ink }]}>{profile.name}</Text>
                  <Text numberOfLines={1} style={[styles.friendStatus, { color: t.sub }]}>
                    {profile.selfIntroduction?.trim() || `${profile.age}세 · ${profile.area}`}
                  </Text>
                </View>
                <Feather name="chevron-right" size={16} color={t.sub} />
              </Pressable>
            );
          })}
        </>}
        {section === '소식' && <>
          <View style={styles.questions}>
            <Text accessibilityRole="header" style={[TYPE.heading, { color: t.ink }]}>한 줄 질문</Text>
            {newsQuestions.map(question => {
              const answered = !!state.questionActivity[question.id]?.answer;
              const count = question.replies.length + Number(answered);
              const preview = latestAnonymousReply(question.replies);
              return <Pressable key={question.id} accessibilityRole="button"
                onPress={() => router.push(`/news/${question.id}`)} style={[styles.question, { borderBottomColor: t.line }]}>
                <View style={styles.flex}>
                  <Text style={[TYPE.label, { color: t.ink }]}>{question.prompt}</Text>
                  {preview && <Text numberOfLines={2} style={[TYPE.supporting, { color: t.sub, marginTop: SPACE.s }]}>
                    “{preview.text}”
                  </Text>}
                  <Text style={[TYPE.action, { color: count ? t.sub : t.mark, marginTop: SPACE.s }]}>
                    {count ? `답변 ${count}개 보기` : '첫 답변 남기기'}{answered ? ' · 내가 답한 질문' : ''}
                  </Text>
                </View>
                <Feather name="chevron-right" size={16} color={t.sub} />
              </Pressable>;
            })}
          </View>
          {tasteCard && (
            <View style={[styles.taste, { borderColor: t.line }]}>
              <Text accessibilityRole="header" style={[TYPE.label, { color: t.ink }]}>오늘의 취향 카드</Text>
              {tasteCard.picked === null ? <TasteCardView card={tasteCard} onPick={choice => state.pickTasteCard(tasteCard.id, choice)} />
                : <Pressable accessibilityRole="button" accessibilityLabel="내 이야기 기록 보기"
                    onPress={() => router.push('/story')} style={styles.tasteResult}>
                    <View style={styles.flex}>
                      <Text accessibilityLiveRegion="polite" style={[TYPE.body, { color: t.ink }]}>{tasteCard.options[tasteCard.picked]}</Text>
                      <Text style={[TYPE.caption, { color: t.sub }]}>내 이야기 기록에 담았어요</Text>
                    </View>
                    <Feather name="chevron-right" size={16} color={t.sub} />
                  </Pressable>}
            </View>
          )}
        </>}
      </ScrollView>
      {section === '대화' && guideQuestion && <HomeGuideCard
        label="소식 · 한 줄 질문" title={guideQuestion.prompt}
        action="익명 답변 보기" onPress={() => router.push(`/news/${guideQuestion.id}`)}
      />}
    </Screen>
  );
}

function HomeAction({ icon, label, onPress }: {
  icon: 'shopping-bag' | 'settings' | 'edit-2'; label: string; onPress: () => void;
}) {
  const t = useTheme();
  const edit = icon === 'edit-2';
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress}
    style={({ pressed }) => [styles.action, pressed && { backgroundColor: t.fill }]}>
    <View style={[edit && [styles.editIcon, { backgroundColor: t.fill }], icon === 'shopping-bag' && styles.shopGlyph]}>
      <Feather name={icon} size={edit ? 15 : 22} color={edit ? t.sub : t.ink} />
    </View>
  </Pressable>;
}

function AiFriendName({ name }: { name: string }) {
  const t = useTheme();
  const { aiBadge } = useLocalSearchParams<{ aiBadge?: string }>();
  const solid = __DEV__ && aiBadge === 'solid';
  return (
    <View style={styles.nameRow}>
      <Text style={[TYPE.label, { color: t.ink }]}>{name}</Text>
      <View style={[styles.aiChip, solid && styles.aiChipSolid]}>
        <Text style={[styles.aiChipText, solid && styles.aiChipSolidText]}>AI</Text>
      </View>
    </View>
  );
}

function FirstGreeting({ text }: { text: string }) {
  const t = useTheme();
  const router = useRouter();
  return (
    <View style={[styles.greeting, { borderColor: t.line, backgroundColor: t.bg }]}>
      <View style={styles.greetingSender}>
        <Pressable accessibilityRole="button" accessibilityLabel="갈피의 방 보기" onPress={() => router.push('/galpi/room')}>
          <GalpiAvatar size={48} radius={14} />
        </Pressable>
        <AiFriendName name="갈피" />
      </View>
      <Text style={[TYPE.body, { color: t.ink }]}>{text}</Text>
      <Pressable accessibilityRole="button" onPress={() => router.push('/galpi/chat')}
        style={[styles.greetingReply, { backgroundColor: t.mark }]}>
        <Text style={[TYPE.primaryButton, { color: t.onMark }]}>갈피에게 답장하기</Text>
      </Pressable>
    </View>
  );
}

function GalpiRow({ subtitle, event, at, focusMessageId, unreadCount = 0, friend, divider }: { subtitle: string; event?: GalpiRowModel['event']; at?: string; focusMessageId?: string; unreadCount?: number; friend?: boolean; divider?: boolean }) {
  const t = useTheme();
  const router = useRouter();
  const openProfile = () => router.push('/galpi/room');
  const avatar = <View style={[styles.galpiFrame, { borderColor: t.line, borderRadius: friend ? 12 : 14 }]}><GalpiAvatar size={friend ? 44 : 48} radius={friend ? 11 : 13} /></View>;
  const description = <>
    <AiFriendName name="갈피" />
    <Text numberOfLines={1} style={[styles.friendStatus, { color: t.sub }]}>{subtitle}</Text>
  </>;
  if (friend) return (
    <Pressable style={styles.friend} accessibilityRole="button" accessibilityLabel="갈피의 방 보기" onPress={openProfile}>
      {avatar}
      <View style={styles.friendContent}>{description}</View>
      <Feather name="chevron-right" size={16} color={t.sub} />
    </Pressable>
  );
  return (
    <ChatListRow
      avatar={avatar} title={<AiFriendName name="갈피" />} preview={subtitle} event={event} at={at} unread={unreadCount} divider={divider}
      profileLabel="갈피의 방 보기"
      chatLabel={`AI 친구 갈피와 대화하기, ${subtitle}${unreadCount ? `, 안 읽은 메시지 ${unreadCount}개` : ''}`}
      onProfile={openProfile} onChat={() => router.push(focusMessageId
        ? { pathname: '/galpi/chat', params: { message: focusMessageId } } : '/galpi/chat')}
    />
  );
}

const styles = StyleSheet.create({
  greeting: { marginHorizontal: SPACE.l, marginVertical: SPACE.s, padding: SPACE.l, gap: SPACE.l, borderRadius: 16, borderWidth: 1 },
  greetingSender: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m },
  greetingReply: { minHeight: 44, borderRadius: 10, justifyContent: 'center', alignItems: 'center' },
  flex: { flex: 1 },
  questions: { marginHorizontal: SPACE.l, marginVertical: SPACE.s },
  question: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, paddingVertical: SPACE.m, borderBottomWidth: StyleSheet.hairlineWidth },
  scroll: { paddingBottom: SPACE.xl },
  me: {
    flexDirection: 'row', alignItems: 'center', gap: SPACE.xs,
    marginHorizontal: SPACE.l, paddingTop: SPACE.s, paddingBottom: SPACE.m,
  },
  profileLink: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACE.m },
  photoFrame: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  galpiFrame: { borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, paddingLeft: SPACE.l, paddingRight: 6 },
  brand: { width: 104, height: 29 },
  taste: { marginHorizontal: SPACE.l, padding: SPACE.m, borderWidth: 1, borderRadius: 12 },
  tasteResult: { flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: SPACE.s, marginTop: SPACE.s },
  headerActions: { flexDirection: 'row', alignItems: 'center' },
  shopGlyph: { transform: [{ translateX: 4 }] },
  action: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 22 },
  editIcon: { width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  meSub: { ...TYPE.supporting, marginTop: 2 },
  tabs: { flexDirection: 'row', gap: SPACE.s, marginHorizontal: SPACE.l, marginTop: SPACE.m, marginBottom: SPACE.xs },
  tabsBeforeBanner: { marginTop: 0, marginBottom: SPACE.m },
  bannerAfterTabs: { marginBottom: SPACE.s },
  chipTarget: { minHeight: 44, justifyContent: 'center' },
  chip: { minHeight: 34, minWidth: 56, borderRadius: 17, borderWidth: 1, paddingHorizontal: SPACE.m, paddingVertical: 4, gap: 6, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  history: { marginTop: SPACE.s, paddingTop: SPACE.m, borderTopWidth: StyleSheet.hairlineWidth },
  unknownAvatar: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  friend: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, paddingHorizontal: SPACE.l, paddingVertical: SPACE.s },
  friendContent: { flex: 1, minHeight: 46, justifyContent: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  aiChip: { borderRadius: 10, paddingHorizontal: 5, paddingVertical: 1, backgroundColor: '#E4F2FF' },
  aiChipText: { ...TYPE.caption, color: '#225C91', fontWeight: '600' },
  aiChipSolid: { backgroundColor: '#225C91' },
  aiChipSolidText: { color: '#FFFFFF' },
  friendStatus: { ...TYPE.supporting, marginTop: 2 },
});
