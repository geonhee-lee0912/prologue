/**
 * 개발용 패널 — 미리보기에서 시나리오를 바꾼다. __DEV__ 에서만 보인다.
 */
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { SCENARIO_LABELS, type ScenarioKey } from '../mock/scenarios';
import { isLetterClosed } from '../domain/letters';
import { useAppStore } from '../state/app-store';
import { TYPE, RADIUS, SPACE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';
import { SectionLabel } from './ui';

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  const t = useTheme();
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.chip,
        { borderColor: active ? t.ink : t.line, backgroundColor: active ? t.fill : t.bg },
      ]}
    >
      <Text style={[styles.chipText, { color: t.ink }]}>{label}</Text>
    </Pressable>
  );
}

export function DevPanel() {
  const router = useRouter();
  const scenario = useAppStore((s) => s.scenario);
  const loadScenario = useAppStore((s) => s.loadScenario);
  const letters = useAppStore(s => s.letters);
  const decide = useAppStore(s => s.simulatePartnerDecision);
  const waiting = letters.filter(l => (l.status === 'sharingRequested' || l.status === 'acceptedWaiting') && !isLetterClosed(l, new Date()));
  return (
    <View>
      {__DEV__ && <View style={styles.chips}><Chip label="대화방 공지 편집" active={false} onPress={() => router.push('/dev/announcements')} /></View>}
      {waiting.map(letter => <View key={letter.id}>
        <SectionLabel>{'이번 소개 · ' + (letter.chosenCandidateId ? letter.profiles[letter.chosenCandidateId]?.name ?? '상대' : '상대')}</SectionLabel>
        <View style={styles.chips}>
          <Chip label={letter.status === 'sharingRequested' ? '상대가 공개에 동의' : '상대가 대화 수락'} active={false} onPress={() => decide(letter.id, 'agree')} />
          <Chip label="상대가 소개 넘김" active={false} onPress={() => decide(letter.id, 'decline')} />
          <Chip label="응답 기한 경과" active={false} onPress={() => decide(letter.id, 'expire')} />
        </View>
      </View>)}
      <SectionLabel>개발용 — 시나리오</SectionLabel>
      <View style={styles.chips}>
        {(Object.keys(SCENARIO_LABELS) as ScenarioKey[]).map((key) => (
          <Chip key={key} label={SCENARIO_LABELS[key]} active={scenario === key} onPress={() => loadScenario(key)} />
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.s, paddingHorizontal: SPACE.l },
  chip: { borderWidth: 1, borderRadius: RADIUS.chip, paddingVertical: 6, paddingHorizontal: SPACE.m },
  chipText: TYPE.caption,
});
