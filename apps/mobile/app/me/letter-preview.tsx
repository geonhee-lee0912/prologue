/**
 * @screen 내 편지 미리보기 — 앱 IA v2 3.1 ① "상대에게는 이렇게 소개돼요"
 * 진열되지 않는다는 안심 + 사진·정보를 다듬을 동기. 갈피에게 한 말은 실리지 않는다(하드룰 2).
 */
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { profileDisclosure } from '../../domain/signup-profile';
import { Header, IconButton, Screen } from '../../components/ui';
import { LetterProfileOpening } from '../../components/LetterProfileOpening';
import { PreferenceRow } from '../../components/SettingsList';
import { useAppStore } from '../../state/app-store';
import { useLeadWithStory } from '../../state/use-standing';
import { canEditOwnLetter } from '../../domain/own-letter-stories';
import { myVerifiedLines } from '../../domain/conditions';
import { useLetterDeadline } from '../../state/use-letter-deadline';
import { GUTTER, RADIUS, SPACE, TYPE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

export default function LetterPreviewScreen() {
  const t = useTheme();
  const router = useRouter();
  const age = useAppStore(s => s.me.age);
  const saved = useAppStore((s) => s.signupProfile);
  const letters = useAppStore(s => s.letters);
  const connections = useAppStore(s => s.connections);
  const nextDeadline = letters.map(letter => letter.expiresAt).filter(at => Date.parse(at) > Date.now()).sort()[0];
  const now = useLetterDeadline(nextDeadline);
  const active = letters.filter(letter => canEditOwnLetter({ connections }, letter, now));
  const verifiedConditions = myVerifiedLines(useAppStore(s => s.conditions));
  const profile = saved && { ...profileDisclosure(saved, age).sharedProfile, verifiedConditions };
  const lead = useLeadWithStory();

  return (
    <Screen edges={['top', 'bottom']}>
      <Header title="내 편지 미리보기" onBack={() => (router.canGoBack() ? router.back() : router.replace('/me/profile'))}
        right={saved && <IconButton name="pencil-outline" label="내 프로필 수정" onPress={() => router.push({ pathname: '/me/write-profile', params: { mode: 'edit' } })} />} />
      <ScrollView contentContainerStyle={styles.pad}>
        {active.length > 0 && <View style={styles.section}>
          <Text style={[TYPE.label, { color: t.ink }]}>진행 중인 소개</Text>
          {active.map(letter => {
            const name = letter.profiles[letter.chosenCandidateId!]?.name;
            return <Pressable key={letter.id} accessibilityRole="button" style={[styles.storyRow, { backgroundColor: t.fill }]}
              onPress={() => router.push({ pathname: '/me/letter-stories/[id]', params: { id: letter.id } })}>
              <Ionicons name="mail-outline" size={20} color={t.sub} />
              <Text style={[TYPE.action, { flex: 1, color: t.ink }]}>{name ? name + ' 님에게 전할 내 이야기' : '이번 편지에 담을 내 이야기'}</Text>
              <Ionicons name="chevron-forward" size={16} color={t.placeholder} />
            </Pressable>;
          })}
        </View>}
        {/* 상대가 보는 편지 순서는 본인이 정한다 (컨셉 v2 3.5 ②, 운영자 결정 12-05) */}
        <View style={styles.bleed}><PreferenceRow title="이야기 먼저 보여 주기" value={lead.on} disabled={lead.saving} onChange={lead.change}
          hint="상대에게 가는 편지에서 두 분이 맞는 이유와 내 이야기를 사진보다 먼저 보여 줘요." /></View>
        {lead.failure && <Text style={[TYPE.caption, { color: t.danger }]} accessibilityLiveRegion="polite">{lead.failure}</Text>}
        <Text style={[styles.note, { color: t.sub }]}>
          대표 사진과 소개용 이름은 첫 편지에 담겨요. 서로 공개에 동의하면 아래 프로필을 볼 수 있어요.
        </Text>
        {profile ? <LetterProfileOpening profile={profile} /> : <Pressable accessibilityRole="button"
          style={[styles.storyRow, { backgroundColor: t.fill }]} onPress={() => router.push('/me/write-profile')}>
          <Text style={[TYPE.action, { flex: 1, color: t.ink }]}>내 기본 프로필 작성</Text>
          <Ionicons name="chevron-forward" size={16} color={t.placeholder} />
        </Pressable>}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  pad: { paddingHorizontal: GUTTER.screen, paddingVertical: SPACE.l, gap: SPACE.m },
  bleed: { marginHorizontal: -GUTTER.screen },
  section: { gap: SPACE.s, marginBottom: SPACE.m },
  storyRow: { minHeight: 56, borderRadius: RADIUS.l, flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACE.l, gap: SPACE.m },
  note: TYPE.supporting,
});
