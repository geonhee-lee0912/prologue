import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { COLORS, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';
import { Button, Header, Screen } from './ui';

type RowProps = {
  label: string;
  summary: string;
  checked: boolean;
  onToggle: () => void;
};

function ConsentRow({ label, summary, checked, onToggle }: RowProps) {
  const [expanded, setExpanded] = useState(false);
  return (
    <View style={styles.item}>
      <View style={styles.row}>
        <Pressable accessibilityRole="checkbox" accessibilityLabel={`필수, ${label}`}
          aria-checked={checked} accessibilityState={{ checked }} onPress={onToggle} style={styles.choice}>
          <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={22} color={checked ? COLORS.mark : COLORS.sub} />
          <Text style={styles.label}>[필수] {label}</Text>
        </Pressable>
        <Pressable accessibilityRole="button" accessibilityLabel={`${label} 내용 ${expanded ? '닫기' : '보기'}`}
          aria-expanded={expanded} accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={styles.details}>
          <Text style={styles.detailsLabel}>{expanded ? '닫기' : '내용 보기'}</Text>
        </Pressable>
      </View>
      {expanded && <Text style={styles.summary}>{summary}</Text>}
    </View>
  );
}

type SignupConsentProps = {
  terms: boolean;
  privacy: boolean;
  toggleTerms: () => void;
  togglePrivacy: () => void;
  onBack: () => void;
  onContinue: () => void;
};

export function SignupConsent({ terms, privacy, toggleTerms, togglePrivacy, onBack, onContinue }: SignupConsentProps) {
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.screen}>
        <Header title="가입하기" onBack={onBack} />
        <ScrollView contentContainerStyle={styles.body}>
          <Text accessibilityRole="header" style={styles.title}>{'가입에 필요한 약관을\n확인해 주세요'}</Text>
          <Text style={styles.intro}>동의 후 본인인증으로 성인 여부를 확인해요.</Text>
          <ConsentRow label="서비스 이용약관" summary="미리보기용 요약이에요. 프롤로그의 이용 기준과 회원 간에 지켜야 할 약속을 안내하는 항목이에요."
            checked={terms} onToggle={toggleTerms} />
          <ConsentRow label="개인정보 수집·이용 동의" summary="미리보기용 요약이에요. 가입과 본인·성인 확인을 위해 어떤 정보를 수집하고 사용하는지 안내하는 항목이에요."
            checked={privacy} onToggle={togglePrivacy} />
        </ScrollView>
        <View style={styles.footer}>
          <Button label="본인인증으로 계속" disabled={!terms || !privacy} onPress={onContinue} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  body: { paddingHorizontal: SPACE.xl, paddingTop: 40, paddingBottom: SPACE.xl },
  title: { ...TYPE.hero, color: COLORS.ink },
  intro: { ...TYPE.body, color: COLORS.sub, marginTop: SPACE.s, marginBottom: 32 },
  item: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.line },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  choice: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACE.s, minHeight: 56 },
  label: { ...TYPE.label, flexShrink: 1, color: COLORS.ink },
  details: { minHeight: 44, justifyContent: 'center' },
  detailsLabel: { ...TYPE.supporting, color: COLORS.sub, textDecorationLine: 'underline' },
  summary: { ...TYPE.supporting, color: COLORS.sub, paddingBottom: SPACE.l },
  footer: { flexDirection: 'row', paddingHorizontal: SPACE.xl, paddingVertical: SPACE.l },
});
