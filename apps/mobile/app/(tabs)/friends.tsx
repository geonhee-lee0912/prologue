/** 홈 — 내 프로필, 도착한 편지, 연결된 상대와의 대화, AI 친구. */
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { PersonChatRow } from '../../components/PersonChatRow';
import { GalpiAvatar } from '../../components/GalpiAvatar';
import { IconButton, Screen, TabTitle } from '../../components/ui';
import { Photo } from '../../components/Photo';
import { buildChatList } from '../../domain/chat-list';
import { expiryLabel, isAwaitingMyAnswer } from '../../domain/letters';
import { useAppStore } from '../../state/app-store';
import { TYPE, SPACE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

export default function FriendsTab() {
  const t = useTheme();
  const router = useRouter();
  const state = useAppStore();
  const now = new Date();
  const letter = state.letters.find(item => isAwaitingMyAnswer(item, now));
  const chats = buildChatList(state);
  const introduction = state.signupProfile?.selfIntroduction?.trim();

  return (
    <Screen edges={['top', 'bottom']}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TabTitle title="홈" right={<IconButton name="settings-outline" label="설정" onPress={() => router.push('/settings')} />} />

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

        {letter && (
          <Pressable accessibilityRole="button" onPress={() => router.push(`/letter/${letter.id}`)}
            style={[styles.banner, { backgroundColor: '#FBF1EC' }]}>
            <Ionicons name="mail-outline" size={26} color={t.mark} />
            <View style={styles.flex}>
              <Text style={[TYPE.label, { color: t.ink }]}>갈피의 편지가 왔어요</Text>
              <Text style={[styles.friendStatus, { color: t.sub }]}>{expiryLabel(letter)}</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={t.sub} />
          </Pressable>
        )}

        {(chats.active.length > 0 || chats.past.length > 0) && (
          <>
            <View style={styles.section}>
              <Text accessibilityRole="header" style={[TYPE.label, { color: t.ink }]}>대화</Text>
              {chats.past.length > 0 && (
                <Pressable accessibilityRole="button" onPress={() => router.push('/chats')}>
                  <Text style={[TYPE.action, { color: t.sub }]}>전체 보기</Text>
                </Pressable>
              )}
            </View>
            {chats.active.map(row => <PersonChatRow key={row.id} row={row} />)}
          </>
        )}

        <View style={styles.section}>
          <Text accessibilityRole="header" style={[TYPE.label, { color: t.ink }]}>AI 친구</Text>
        </View>
        <View style={styles.friend}>
          <Pressable accessibilityRole="button" accessibilityLabel="갈피의 방 열기" onPress={() => router.push('/galpi/profile')}
            style={[styles.galpiFrame, { borderColor: t.line }]}>
            <GalpiAvatar size={44} radius={11} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="갈피와 대화하기" onPress={() => router.push('/galpi/chat')} style={styles.friendContent}>
            <Text style={[styles.friendName, { color: t.ink }]}>갈피</Text>
            <Text style={[styles.friendStatus, { color: t.sub }]}>나를 알아가며 소개팅을 주선하는 AI 친구</Text>
          </Pressable>
        </View>
        <View style={styles.friend} accessible accessibilityLabel="새 친구, 곧 만나요">
          <View style={[styles.unknownAvatar, { backgroundColor: t.fill }]}>
            <Text style={[TYPE.heading, { color: t.sub }]}>?</Text>
          </View>
          <View style={styles.friendContent}>
            <Text style={[styles.friendName, { color: t.ink, letterSpacing: 2 }]}>○○○○○</Text>
            <Text style={[styles.friendStatus, { color: t.sub }]}>곧 만나요</Text>
          </View>
        </View>

      </ScrollView>
    </Screen>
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
  banner: { minHeight: 96, flexDirection: 'row', alignItems: 'center', padding: SPACE.l, gap: SPACE.m, marginHorizontal: SPACE.l, marginBottom: SPACE.s, borderRadius: 12 },
  editByIntro: { marginTop: SPACE.xl },
  meSub: { ...TYPE.supporting, marginTop: 2 },
  section: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginHorizontal: SPACE.l, marginTop: SPACE.xl, marginBottom: SPACE.xs },
  unknownAvatar: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  friend: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, paddingHorizontal: SPACE.l, paddingVertical: SPACE.s },
  friendContent: { flex: 1, minHeight: 46, justifyContent: 'center' },
  friendName: TYPE.label,
  friendStatus: { ...TYPE.supporting, marginTop: 2 },
});
