import { useState } from 'react';
import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { PersonChatRow } from '../../components/PersonChatRow';
import { GalpiAvatar } from '../../components/GalpiAvatar';
import { IconButton, Screen } from '../../components/ui';
import { Photo } from '../../components/Photo';
import { buildChatList } from '../../domain/chat-list';
import { connectedFriendProfile, expiryLabel, pinnedLetter } from '../../domain/letters';
import type { Letter } from '../../domain/types';
import { useAppStore } from '../../state/app-store';
import { TYPE, SPACE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

const homeTabs = ['대화', '친구', '소개'] as const;

export default function FriendsTab() {
  const t = useTheme();
  const router = useRouter();
  const state = useAppStore();
  const params = useLocalSearchParams<{ section?: string }>();
  const [section, setSection] = useState<(typeof homeTabs)[number]>(params.section === 'intro' ? '소개' : '대화');
  const letter = pinnedLetter(state.letters, new Date());
  const chats = buildChatList(state);
  const introduction = state.signupProfile?.selfIntroduction?.trim();
  const galpiLastAt = state.galpiMessages[state.galpiMessages.length - 1]?.at ?? '';
  const threads = [
    { kind: 'galpi' as const, lastAt: galpiLastAt },
    ...chats.active.map(row => ({ kind: 'person' as const, lastAt: row.lastAt ?? '', row })),
  ].sort((a, b) => b.lastAt.localeCompare(a.lastAt));

  const currentLetter = letter && (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/letter/${letter.id}`)}
      style={[styles.letter, { backgroundColor: '#FBF1EC' }]}>
      <Ionicons name="mail-outline" size={19} color={t.mark} />
      <View style={styles.flex}>
        <Text style={[TYPE.action, { color: t.ink }]}>
          {letter.status === 'acceptedWaiting' ? '상대의 답을 기다리고 있어요' : '갈피의 소개 편지가 왔어요'}
        </Text>
      </View>
      <Ionicons name="chevron-forward" size={16} color={t.sub} />
    </Pressable>
  );

  return (
    <Screen edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.header}>
          <Image source={require('../../assets/brand/prologue-wordmark-friendly.png')} accessibilityLabel="Prologue"
            contentFit="contain" style={styles.brand} />
          <View style={styles.headerActions}>
            <IconButton name="bag-handle-outline" label="상점" onPress={() => router.push('/shop')} />
            <IconButton name="settings-outline" label="설정" onPress={() => router.push('/settings')} />
          </View>
        </View>

        <View style={styles.me}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${state.userName}, 내 소개 프로필 보기`}
            onPress={() => router.push('/me/letter-preview')}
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
          <View style={introduction ? styles.editByIntro : undefined}>
            <IconButton name="pencil-outline" size={17} label="내 프로필 수정"
              onPress={() => router.push({ pathname: '/me/write-profile', params: { mode: 'edit' } })} />
          </View>
        </View>

        <View style={[styles.banner, { backgroundColor: t.fill }]} />
        {section !== '소개' && currentLetter}

        <View accessibilityRole="tablist" style={styles.tabs}>
          {homeTabs.map(tab => (
            <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: section === tab }}
              onPress={() => setSection(tab)} style={[styles.chip, { backgroundColor: section === tab ? t.ink : t.fill }]}>
              <Text style={[TYPE.action, { color: section === tab ? t.onInk : t.sub }]}>{tab}</Text>
            </Pressable>
          ))}
        </View>
        {section === '대화' ? <>
          {threads.map(thread => thread.kind === 'person'
            ? <PersonChatRow key={thread.row.id} row={thread.row} />
            : <GalpiRow key="galpi-chat" subtitle={chats.galpi.preview} hasNew={chats.galpi.hasNew} />)}
          {chats.past.length > 0 && <Pressable accessibilityRole="button" onPress={() => router.push('/chats')} style={styles.history}>
            <Text style={[TYPE.action, { color: t.sub }]}>전체 대화 보기</Text>
          </Pressable>}
        </> : null}
        {section === '친구' && <>
          <GalpiRow subtitle="나를 알아가며 어울리는 사람을 소개해요" />
          {state.connections.map(connection => {
            const profile = connectedFriendProfile(connection, state.letters);
            if (!profile) return null;
            return (
              <Pressable key={connection.id} style={styles.friend} accessibilityRole="button"
                accessibilityLabel={`${profile.name} 님 소개 프로필 보기`}
                onPress={() => router.push(`/friend/${connection.id}`)}>
                <Photo uri={profile.photoUri} name={profile.name} width={46} height={46} rounded={12} />
                <View style={styles.friendContent}>
                  <Text style={[TYPE.label, { color: t.ink }]}>{profile.name}</Text>
                  <Text numberOfLines={1} style={[styles.friendStatus, { color: t.sub }]}>
                    {profile.selfIntroduction?.trim() || `${profile.age}세 · ${profile.area}`}
                  </Text>
                </View>
                <Ionicons name="chevron-forward" size={16} color={t.sub} />
              </Pressable>
            );
          })}
          <View style={styles.friend} accessible accessibilityLabel="새 AI 친구, 곧 만나요">
            <View style={[styles.unknownAvatar, { backgroundColor: t.fill }]}>
              <Text style={[TYPE.heading, { color: t.sub }]}>?</Text>
            </View>
            <View style={styles.friendContent}>
              <AiFriendName name="○○○○○" />
              <Text style={[styles.friendStatus, { color: t.sub }]}>곧 만나요</Text>
            </View>
          </View>
        </>}
        {section === '소개' && <IntroductionSlot letter={letter} />}
      </ScrollView>
    </Screen>
  );
}

function IntroductionSlot({ letter }: { letter: Letter | null }) {
  const t = useTheme();
  const router = useRouter();
  const waiting = letter?.status === 'acceptedWaiting';
  const story = letter?.candidates.find(c => c.id === letter.chosenCandidateId)?.storyLine;
  const title = waiting ? '상대의 답을 기다리고 있어요' : '갈피의 편지가 도착했어요';
  const action = letter ? '받은 편지 열기' : '갈피와 이야기하기';

  return <View style={[styles.paper, { borderColor: t.line, backgroundColor: letter ? '#FCF5F0' : t.bg }]}>
    {letter ? <>
      <Text accessibilityRole="header" style={[TYPE.heading, { color: t.ink }]}>{title}</Text>
      <View style={styles.message}>
        <Ionicons name="mail-outline" size={36} color={t.mark} />
        <Text style={[TYPE.heading, { color: t.ink, textAlign: 'center' }]}>
          {story || (letter.status === 'choosing' ? '어느 분의 이야기를 먼저 들어볼까요?' : '갈피가 보낸 소개 편지예요.')}
        </Text>
        <Text style={[TYPE.caption, { color: t.sub }]}>{expiryLabel(letter)}</Text>
      </View>
    </> : <View style={styles.invitation}>
      <GalpiAvatar expression="curious" size={80} radius={0} />
      <Text accessibilityRole="header" style={[TYPE.heading, { color: t.ink }]}>어떤 사람과 있을 때 가장 편해요?</Text>
      <Text style={[TYPE.body, { color: t.sub }]}>이런 이야기를 들으면, 갈피가 어떤 분을 소개해 주면 좋을지 조금 더 알 수 있어요.</Text>
    </View>}
    <Pressable accessibilityRole="button" accessibilityLabel={action}
      onPress={() => router.push(letter ? `/letter/${letter.id}` : '/galpi/chat')} style={[styles.paperAction, { borderColor: t.line }]}>
      <Text style={[TYPE.action, { color: t.ink }]}>{action}</Text>
      <Ionicons name="chevron-forward" size={16} color={t.sub} />
    </Pressable>
  </View>;
}

function AiFriendName({ name }: { name: string }) {
  const t = useTheme();
  return (
    <View style={styles.nameRow}>
      <Text style={[TYPE.label, { color: t.ink }]}>{name}</Text>
      <View style={[styles.aiChip, { backgroundColor: t.fill }]}>
        <Text style={[TYPE.caption, { color: t.sub }]}>AI 친구</Text>
      </View>
    </View>
  );
}

function GalpiRow({ subtitle, hasNew }: { subtitle: string; hasNew?: boolean }) {
  const t = useTheme();
  const router = useRouter();
  return (
    <View style={styles.friend}>
      <Pressable accessibilityRole="button" accessibilityLabel="갈피의 방 열기" onPress={() => router.push('/galpi/profile')}
        style={[styles.galpiFrame, { borderColor: t.line }]}>
        <GalpiAvatar size={44} radius={11} />
      </Pressable>
      <Pressable accessibilityRole="button" accessibilityLabel="AI 친구 갈피와 대화하기" onPress={() => router.push('/galpi/chat')} style={styles.friendContent}>
        <AiFriendName name="갈피" />
        <Text numberOfLines={1} style={[styles.friendStatus, { color: t.sub }]}>{subtitle}</Text>
      </Pressable>
      {hasNew && <View accessible accessibilityLabel="새 메시지" style={[styles.dot, { backgroundColor: t.mark }]} />}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingBottom: SPACE.xl },
  me: {
    flexDirection: 'row', alignItems: 'center', gap: SPACE.xs,
    marginHorizontal: SPACE.l, paddingVertical: SPACE.l, marginBottom: SPACE.xs,
  },
  profileLink: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACE.m },
  photoFrame: { borderRadius: 16, borderWidth: 1, overflow: 'hidden' },
  galpiFrame: { borderRadius: 12, borderWidth: 1, overflow: 'hidden' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 52, paddingHorizontal: SPACE.l },
  brand: { width: 96, height: 26 },
  banner: { height: 96, marginHorizontal: SPACE.l, marginBottom: SPACE.s, borderRadius: 12 },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  letter: { minHeight: 46, flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACE.m, gap: SPACE.s, marginHorizontal: SPACE.l, marginBottom: SPACE.s, borderRadius: 12 },
  paper: { marginHorizontal: SPACE.l, marginTop: SPACE.xs, paddingHorizontal: SPACE.l, paddingTop: SPACE.l, borderWidth: 1, borderRadius: 16, gap: SPACE.l },
  message: { alignItems: 'center', justifyContent: 'center', gap: SPACE.m, paddingHorizontal: SPACE.m, paddingVertical: SPACE.xl },
  invitation: { gap: SPACE.s, paddingBottom: SPACE.xs },
  paperAction: { borderTopWidth: StyleSheet.hairlineWidth, minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  editByIntro: { marginTop: SPACE.xl },
  meSub: { ...TYPE.supporting, marginTop: 2 },
  tabs: { flexDirection: 'row', gap: SPACE.s, marginHorizontal: SPACE.l, marginVertical: SPACE.m },
  chip: { minHeight: 36, borderRadius: 18, paddingHorizontal: SPACE.l, alignItems: 'center', justifyContent: 'center' },
  history: { alignSelf: 'flex-end', padding: SPACE.l },
  dot: { width: 7, height: 7, borderRadius: 4 },
  unknownAvatar: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  friend: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, paddingHorizontal: SPACE.l, paddingVertical: SPACE.s },
  friendContent: { flex: 1, minHeight: 46, justifyContent: 'center' },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  aiChip: { borderRadius: 10, paddingHorizontal: 7, paddingVertical: 1 },
  friendStatus: { ...TYPE.supporting, marginTop: 2 },
});
