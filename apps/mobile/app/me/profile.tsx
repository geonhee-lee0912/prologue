import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { PersonProfile } from '../../components/PersonProfile';
import type { IconName } from '../../components/ui';
import { activityLine, introductionFacts, letterDetails } from '../../domain/signup-profile';
import { useAppStore } from '../../state/app-store';
import { SPACE, TYPE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

function ProfileAction({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={styles.action}>
      <Ionicons name={icon} size={23} color={t.ink} />
      <Text style={[TYPE.action, { color: t.ink }]}>{label}</Text>
    </Pressable>
  );
}

export default function MyProfileScreen() {
  const router = useRouter();
  const t = useTheme();
  const name = useAppStore(s => s.userName);
  const profile = useAppStore(s => s.signupProfile);
  const me = useAppStore(s => s.me);
  const summary = [`만 ${me.age}세`, profile?.area || me.area].filter(Boolean).join(' · ');
  const facts = profile ? [activityLine(profile), ...letterDetails(profile), ...introductionFacts(profile)].filter(Boolean)
    : [...me.practical, ...me.badges, ...me.allowedConditions];
  return (
    <PersonProfile name={name} photos={profile?.photos ?? []} introduction={profile?.selfIntroduction} summary={summary} facts={facts}
      onClose={() => router.canGoBack() ? router.back() : router.replace('/friends')} actions={
        <View style={[styles.actions, { borderTopColor: t.line, backgroundColor: t.bg }]}>
          <ProfileAction icon="pencil-outline" label="프로필 편집" onPress={() => router.push({ pathname: '/me/write-profile', params: { mode: 'edit' } })} />
          <ProfileAction icon="book-outline" label="내 이야기" onPress={() => router.push('/story')} />
          <ProfileAction icon="mail-outline" label="편지 미리보기" onPress={() => router.push('/me/letter-preview')} />
        </View>
      } />
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, paddingHorizontal: SPACE.l, paddingVertical: SPACE.s },
  action: { flex: 1, minHeight: 68, alignItems: 'center', justifyContent: 'center', gap: SPACE.xs },
});
