import { FILTER_CONFIRMED_NOTE } from '@prologue/shared';
import { Ionicons } from '@expo/vector-icons';
import { Platform, StyleSheet, View } from 'react-native';
import { letterInfoSections } from '../domain/letter-profile-info';
import type { LetterProfile } from '../domain/types';
import { SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';
import { LetterPhotoGallery } from './LetterPhotoGallery';

type ProfileOpening = Pick<LetterProfile, 'name' | 'photoUri' | 'additionalPhotoUris' | 'age' | 'area' | 'practical' | 'badges' | 'allowedConditions' | 'selfIntroduction' | 'verifiedConditions' | 'conditionsConfirmed'>;
type InfoSection = ReturnType<typeof letterInfoSections>[number];

function ProfileSection({ title, rows }: InfoSection) {
  const t = useTheme();
  const dating = title === '연애와 가족' ? rows.find(row => row.label === '연애를 시작할 때') : undefined;
  return <View style={[styles.section, { borderColor: t.fill }]}>
    <Text accessibilityRole="header" style={[TYPE.heading, styles.sectionHeading, { color: t.ink }]}>{title}</Text>
    {dating && <View style={[styles.dating, { backgroundColor: t.fill }]}>
      <View style={styles.datingLabel}>
        <Ionicons accessible={false} name="heart" size={15} color={t.mark} />
        <Text style={[TYPE.supporting, { color: t.sub }]}>{dating.label}</Text>
      </View>
      <Text textBreakStrategy="balanced" lineBreakStrategyIOS="hangul-word"
        style={[TYPE.heading, styles.datingAnswer, { color: t.ink }]}>{dating.value}</Text>
    </View>}
    {rows.filter(row => row !== dating).map(({ label, value }) => <View key={label} style={styles.row}>
      <Text style={[TYPE.supporting, styles.label, { color: t.sub }]}>{label}</Text>
      <Text textBreakStrategy="balanced" lineBreakStrategyIOS="hangul-word"
        style={[TYPE.label, styles.value, { color: t.ink }]}>{value}</Text>
    </View>)}
  </View>;
}

/** 수신용으로 이미 공개된 값만 배치한다. 원래의 서술형 정보도 그대로 읽을 수 있다. */
export function LetterProfileOpening({ profile, showPhoto = true }: { profile: ProfileOpening; showPhoto?: boolean }) {
  const t = useTheme();
  const photos = [profile.photoUri, ...(profile.additionalPhotoUris ?? [])].filter((uri): uri is string => !!uri);
  const introduction = profile.selfIntroduction?.trim();
  const badges = profile.badges.filter(badge => badge !== '재직 확인');
  return <View style={styles.opening}>
    {showPhoto && <LetterPhotoGallery key={photos[0]} name={profile.name} photos={photos} />}
    <View style={styles.identity}>
      <View style={styles.nameLine}>
        <Text accessibilityRole="header" style={[TYPE.hero, { color: profile.name ? t.ink : t.sub }]}>
          {profile.name ? profile.name + ' 님' : '소개용 이름'}
        </Text>
        <Text style={[TYPE.supporting, { color: t.sub }]}>만 {profile.age}세</Text>
      </View>
      {badges.length > 0 && <View style={styles.verifications}>
        {badges.map(badge => <View key={badge} style={styles.verification}>
          <Ionicons name="shield-checkmark-outline" size={15} color={t.sub} />
          <Text style={[TYPE.caption, { color: t.sub }]}>{badge}</Text>
        </View>)}
      </View>}
    </View>
    {/* 인증하고 공개를 고른 조건, 공개하지 않았지만 내 필터에 맞는다는 사실 (컨셉 v2 6장) */}
    {(!!profile.verifiedConditions?.length || profile.conditionsConfirmed) && <View style={styles.conditions}>
      {profile.verifiedConditions?.map(line => <View key={line} style={styles.verification}>
        <Ionicons name="shield-checkmark-outline" size={15} color={t.sub} />
        <Text style={[TYPE.supporting, { color: t.ink }]}>{line}</Text>
      </View>)}
      {profile.conditionsConfirmed && <View style={styles.verification}>
        <Ionicons name="checkmark-circle-outline" size={15} color={t.sub} />
        <Text style={[TYPE.supporting, { color: t.ink }]}>{FILTER_CONFIRMED_NOTE}</Text>
      </View>}
    </View>}
    {!!introduction && <View style={styles.intro}>
      <Text accessibilityRole="header" style={[TYPE.label, { color: t.ink }]}>자기소개</Text>
      {introduction.split(/\n\s*\n/).map((paragraph, index) =>
        <Text key={index} style={[TYPE.body, styles.introduction, { color: t.ink }]}>{paragraph}</Text>)}
    </View>}
    {letterInfoSections(profile).map(section => <ProfileSection key={section.title} {...section} />)}
  </View>;
}

const styles = StyleSheet.create({
  opening: { gap: SPACE.xl },
  identity: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: SPACE.s },
  nameLine: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: SPACE.s, paddingLeft: SPACE.s },
  verifications: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.s },
  conditions: { gap: SPACE.xs, paddingHorizontal: SPACE.s },
  verification: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  intro: { gap: SPACE.m, paddingHorizontal: SPACE.s },
  section: { borderTopWidth: SPACE.s, marginHorizontal: -SPACE.l, paddingTop: SPACE.xl, paddingHorizontal: SPACE.xl },
  sectionHeading: { marginBottom: SPACE.m },
  dating: { borderRadius: 16, padding: SPACE.l, marginBottom: SPACE.s, gap: SPACE.s },
  datingLabel: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
  datingAnswer: { lineHeight: 28, ...Platform.select({ web: { textWrap: 'balance', wordBreak: 'keep-all' } }) },
  row: { flexDirection: 'row', alignItems: 'baseline', gap: SPACE.m, paddingVertical: SPACE.s },
  label: { width: '32%', maxWidth: 124 },
  value: { flex: 1, textAlign: 'right', ...Platform.select({ web: { textWrap: 'balance', wordBreak: 'keep-all', overflowWrap: 'anywhere' } }) },
  introduction: { lineHeight: 26 },
});
