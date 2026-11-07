import { Ionicons } from '@expo/vector-icons';
import { Link } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { COLORS, SPACE, TYPE } from '../theme/tokens';
import { signupDocuments } from '../domain/signup-documents';
import { Text } from './AppText';
import { Button, Header, Screen } from './ui';

type RowProps = {
  document: keyof typeof signupDocuments;
  checked: boolean;
  onToggle: () => void;
};

function ConsentRow({ document, checked, onToggle }: RowProps) {
  const label = signupDocuments[document].title;
  return (
    <View style={styles.item}>
      <View style={styles.row}>
        <Pressable accessibilityRole="checkbox" accessibilityLabel={`필수, ${label}`}
          aria-checked={checked} accessibilityState={{ checked }} onPress={onToggle} style={styles.choice}>
          <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={22} color={checked ? COLORS.mark : COLORS.sub} />
          <Text style={styles.label}>[필수] {label}</Text>
        </Pressable>
        <Link href={{ pathname: '/signup-documents/[document]', params: { document } }} asChild>
          <Pressable accessibilityRole="link" accessibilityLabel={`${label} 상세 보기`} style={styles.details}>
            <Ionicons name="chevron-forward" size={20} color={COLORS.sub} />
          </Pressable>
        </Link>
      </View>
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
        <Header title="약관 동의" onBack={onBack} />
        <ScrollView contentContainerStyle={styles.body}>
          <Text accessibilityRole="header" style={styles.title}>{'가입에 필요한 약관을\n확인해 주세요'}</Text>
          <Text style={styles.intro}>동의 후 본인인증으로 성인 여부를 확인해요.</Text>
          <ConsentRow document="terms" checked={terms} onToggle={toggleTerms} />
          <ConsentRow document="privacy" checked={privacy} onToggle={togglePrivacy} />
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
  details: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  footer: { flexDirection: 'row', paddingHorizontal: SPACE.xl, paddingVertical: SPACE.l },
});
