/**
 * @screen 친구 탭 — 내 프로필 → 중요한 일 카드 → 친구(갈피).
 * 사람은 이 화면에 들어오지 않는다(하드룰 1). "친구 추가"가 없다.
 */
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { EventCard } from '../../components/EventCard';
import { GalpiAvatar } from '../../components/GalpiAvatar';
import { Screen, SectionLabel, TabTitle } from '../../components/ui';
import { Photo } from '../../components/Photo';
import { galpiPreview } from '../../domain/chat-list';
import { type HomeEvent, selectHome } from '../../domain/home';
import { useAppStore } from '../../state/app-store';
import { TYPE, SPACE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

export default function FriendsTab() {
  const t = useTheme();
  const router = useRouter();
  const state = useAppStore();
  const now = new Date();
  const { primary, secondary } = selectHome(state, now);
  const introduction = state.signupProfile?.selfIntroduction?.trim();
  let galpiLine = primary.galpiLine;
  for (let i = state.galpiMessages.length - 1; i >= 0; i--) {
    const message = state.galpiMessages[i];
    if (message.from === 'galpi') {
      galpiLine = galpiPreview(message);
      break;
    }
  }

  const openEvent = (event: HomeEvent) => {
    if (!event.card) return;
    router.push(event.card.href);
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TabTitle title="친구" />

        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`${state.userName}, 내 소개 프로필 보기 및 수정`}
          onPress={() => router.push('/me/letter-preview')}
          style={({ pressed }) => [styles.me, { borderBottomColor: t.line, opacity: pressed ? 0.7 : 1 }]}
        >
          <Photo uri={state.signupProfile?.photos[0] ?? null} name={state.userName} width={60} height={60} rounded={21} />
          <View style={styles.flex}>
            <Text numberOfLines={1} style={[TYPE.heading, { color: t.ink }]}>{state.userName}</Text>
            {introduction ? <Text numberOfLines={1} style={[styles.meSub, { color: t.sub }]}>{introduction}</Text> : null}
          </View>
        </Pressable>

        {primary.card ? <EventCard card={primary.card} size="large" onPress={() => openEvent(primary)} /> : null}
        {secondary?.card ? <EventCard card={secondary.card} size="small" onPress={() => openEvent(secondary)} /> : null}

        <SectionLabel>친구</SectionLabel>
        <View style={styles.friend}>
          <Pressable accessibilityRole="button" accessibilityLabel="갈피의 방 열기" onPress={() => router.push('/galpi/profile')}>
            <GalpiAvatar size={46} />
          </Pressable>
          <Pressable accessibilityRole="button" accessibilityLabel="갈피와 대화하기" onPress={() => router.push('/galpi/chat')} style={styles.friendContent}>
            <Text style={[styles.friendName, { color: t.ink }]}>갈피</Text>
            <Text numberOfLines={1} style={[styles.friendStatus, { color: t.sub }]}>
              {galpiLine}
            </Text>
          </Pressable>
        </View>

      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  scroll: { paddingBottom: SPACE.xl },
  me: {
    flexDirection: 'row', alignItems: 'center', gap: SPACE.m,
    marginHorizontal: SPACE.l, paddingVertical: SPACE.l, marginBottom: SPACE.m,
    borderBottomWidth: StyleSheet.hairlineWidth,
  },
  meSub: { ...TYPE.supporting, marginTop: 2 },
  friend: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, paddingHorizontal: SPACE.l, paddingVertical: SPACE.s },
  friendContent: { flex: 1, minHeight: 46, justifyContent: 'center' },
  friendName: TYPE.label,
  friendStatus: { ...TYPE.supporting, marginTop: 2 },
});
