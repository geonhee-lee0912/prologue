/**
 * @screen 갈피의 방 — 앱 IA v2 3.6~3.9. 갈피 프로필도 이 방이다 (따로 있던 프로필 화면은 운영자 화면 검토 2026-12-06 에 합쳤다)
 * 다마고치 요소는 여기에만. 들어오면 갈피가 하던 일을 멈추고 알아본다.
 * 태엽은 보상만 — 게이지·숫자·벌 없음(하드룰 6). 방 꾸미기는 MVP 다음.
 */
import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Text } from '../../components/AppText';
import { RoomScene } from '../../components/RoomScene';
import { GalpiText, IconButton, type IconName } from '../../components/ui';
import { selectHome } from '../../domain/home';
import { shelfBooks } from '../../domain/story-shelf';
import { isNight } from '../../domain/time';
import { loadGalpiMemories } from '../../lib/galpi-memories';
import { useAppStore } from '../../state/app-store';
import { TYPE, SPACE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

const WIND_REACTIONS = [
  '아, 따뜻하다. 고마워요 🙂',
  '태엽이 감기는 소리가 좋아요.',
  '헤헤, 조금 간지러워요.',
] as const;

function Action({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={styles.action}>
      <View style={[styles.actionIcon, { backgroundColor: t.fill }]}>
        <Ionicons name={icon} size={20} color={t.ink} />
      </View>
      <Text style={[styles.actionLabel, { color: t.ink }]}>{label}</Text>
    </Pressable>
  );
}

export default function GalpiRoomScreen() {
  const t = useTheme();
  const router = useRouter();
  const state = useAppStore();
  const [reaction, setReaction] = useState<string | null>(null);
  const now = new Date();
  const line = reaction ?? selectHome(state, now).primary.galpiLine;

  const close = () => (router.canGoBack() ? router.back() : router.replace('/friends'));
  const params = useLocalSearchParams<{ preview?: string }>();
  useEffect(() => { if (!(__DEV__ && params.preview)) void loadGalpiMemories(); }, [params.preview]);
  const wind = () => {
    setReaction(WIND_REACTIONS[state.windCount % WIND_REACTIONS.length]);
    state.windUp();
  };

  return (
    <View style={[styles.flex, { backgroundColor: t.bg }]}>
      <RoomScene
        night={isNight(now)}
        keepsakes={state.keepsakes}
        // 로그인했으면 서버의 서고 — 문장이 두 개 이상인 장마다 한 권 (설계 2026-12-20 내 서고 화면)
        books={state.galpiMemories ? Math.min(15, shelfBooks(state.galpiMemories)) : Math.min(15, state.chapters.length * 3)}
        // 서고는 방 위에 연다 — 뒤로 가면 방으로 돌아온다 (설계 2026-12-20 내 서고 화면: 들어온 곳으로. 내 프로필의 "내 이야기"와 같은 방식)
        onShelfPress={() => router.push('/story')}
      />
      <SafeAreaView edges={['top']} style={styles.closeWrap}>
        {/* 밤에도 읽히도록 방 색과 무관한 흰 칩 위에 둔다 (앱 IA 3.6: 틀은 그대로, 방 안만 바뀐다) */}
        <View style={[styles.actionIcon, styles.floating, { backgroundColor: t.bg }]}>
          <IconButton name="close" label="닫기" onPress={close} />
        </View>
      </SafeAreaView>
      <SafeAreaView edges={['bottom']} style={[styles.panel, { backgroundColor: t.bg }]}>
        <Text style={[styles.name, { color: t.ink }]}>갈피</Text>
        {/* AI 친구임을 밝힌다 (AI 기본법 생성형 AI 고지) */}
        <Text style={[styles.intro, { color: t.sub }]}>나를 알아가며 어울리는 사람을 소개하는 AI 친구</Text>
        <GalpiText style={styles.line}>{line}</GalpiText>
        <View style={styles.actions}>
          <Action icon="chatbubble-outline" label="대화하기" onPress={() => router.dismissTo('/galpi/chat')} />
          <Action icon="key-outline" label="태엽 감기" onPress={wind} />
          <Action
            icon="leaf-outline"
            label="방 꾸미기"
            onPress={() => setReaction('방 꾸미기는 곧 열려요. 어떤 걸 놓을지 저도 기대돼요 🙂')}
          />
        </View>
        {/* 태엽은 인사일 뿐 — 감지 않아도 달라지는 건 없다 (하드룰 6) */}
        <Text style={[styles.hint, { color: t.sub }]}>태엽 감기는 갈피에게 건네는 인사예요. 감지 않아도 달라지는 건 없어요.</Text>
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  closeWrap: { position: 'absolute', left: SPACE.s, top: 0 },
  panel: { paddingHorizontal: SPACE.l, paddingTop: SPACE.m, paddingBottom: SPACE.m, alignItems: 'center', gap: SPACE.s },
  name: TYPE.heading,
  intro: { ...TYPE.caption, textAlign: 'center', marginTop: -SPACE.xs },
  line: { textAlign: 'center' },
  hint: { ...TYPE.caption, textAlign: 'center', marginTop: SPACE.xs },
  actions: { flexDirection: 'row', gap: SPACE.xl, marginTop: SPACE.s },
  action: { alignItems: 'center', gap: SPACE.xs },
  actionIcon: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  floating: { boxShadow: '0 2px 8px rgba(0,0,0,0.07)' },
  actionLabel: TYPE.caption,
});
