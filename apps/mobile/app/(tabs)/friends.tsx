/**
 * @screen 친구 탭 — 내 프로필 → 배너 → 중요한 일(있을 때) → 친구·소식.
 * 사람은 이 화면에 들어오지 않는다(하드룰 1). "친구 추가"가 없다.
 */
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { EventCard } from '../../components/EventCard';
import { GalpiAvatar } from '../../components/GalpiAvatar';
import { IconButton, Screen, TabTitle } from '../../components/ui';
import { Photo } from '../../components/Photo';
import { type HomeEvent, selectHome } from '../../domain/home';
import { useAppStore } from '../../state/app-store';
import { TYPE, SPACE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

export default function FriendsTab() {
  const t = useTheme();
  const router = useRouter();
  const [section, setSection] = useState<'AI 친구' | '매칭 소식'>('AI 친구');
  const state = useAppStore();
  const now = new Date();
  const { primary, secondary } = selectHome(state, now);
  const events = [primary, secondary].filter((event): event is HomeEvent =>
    !!event?.card && (event.kind !== 'interviewResume' || state.interview.step > 0));
  const introduction = state.signupProfile?.selfIntroduction?.trim();

  const openEvent = (event: HomeEvent) => {
    if (!event.card) return;
    router.push(event.card.href);
  };

  return (
    <Screen>
      <ScrollView contentContainerStyle={styles.scroll}>
        <TabTitle title="친구" />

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
        {events.map((event, index) => event.card && (
          <EventCard key={event.kind} card={event.card} size={index === 0 ? 'large' : 'small'} onPress={() => openEvent(event)} />
        ))}

        <View accessibilityRole="tablist" style={styles.tabs}>
          {(['AI 친구', '매칭 소식'] as const).map((tab) => (
            <Pressable key={tab} accessibilityRole="tab" accessibilityState={{ selected: section === tab }}
              onPress={() => setSection(tab)} hitSlop={{ top: 5, bottom: 5 }}
              style={[styles.chip, { backgroundColor: section === tab ? t.ink : t.fill }]}>
              <Text style={[TYPE.action, { color: section === tab ? t.onInk : t.sub }]}>{tab}</Text>
            </Pressable>
          ))}
        </View>
        {section === 'AI 친구' ? <>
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
        </> : <Text style={[styles.empty, { color: t.sub }]}>아직 소식이 없어요.</Text>}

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
  banner: { height: 96, marginHorizontal: SPACE.l, marginBottom: SPACE.s, borderRadius: 12 },
  editByIntro: { marginTop: SPACE.xl },
  meSub: { ...TYPE.supporting, marginTop: 2 },
  tabs: { flexDirection: 'row', gap: SPACE.s, marginHorizontal: SPACE.l, marginVertical: SPACE.m },
  chip: { minHeight: 34, borderRadius: 17, paddingHorizontal: SPACE.l, alignItems: 'center', justifyContent: 'center' },
  unknownAvatar: { width: 46, height: 46, borderRadius: 15, alignItems: 'center', justifyContent: 'center' },
  empty: { ...TYPE.supporting, textAlign: 'center', margin: SPACE.xl },
  friend: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, paddingHorizontal: SPACE.l, paddingVertical: SPACE.s },
  friendContent: { flex: 1, minHeight: 46, justifyContent: 'center' },
  friendName: TYPE.label,
  friendStatus: { ...TYPE.supporting, marginTop: 2 },
});
