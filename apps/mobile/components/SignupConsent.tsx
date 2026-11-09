import { Ionicons } from '@expo/vector-icons';
import { Link } from 'expo-router';
import { useAppStore } from '../state/app-store';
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
        </Pressable>
        <Link href={{ pathname: '/signup-documents/[document]', params: { document } }} asChild>
          <Pressable accessibilityRole="link" accessibilityLabel={`${label} 상세 보기`} style={styles.details}>
            <Text style={styles.label}>[필수] {label}</Text>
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
  // 상세 문안은 검토 중이다. 미리보기의 체크를 서버의 민감정보 처리 동의로 기록하지 않는다.
  const draft = useAppStore(s => s.draftSensitiveConsent);
  const sensitive = draft.chat;
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.screen}>
        <Header title="약관 동의" onBack={onBack} />
        <ScrollView contentContainerStyle={styles.body}>
          <Text accessibilityRole="header" style={styles.title}>{'가입에 필요한 약관을\n확인해 주세요'}</Text>
          <Text style={styles.intro}>동의 후 본인인증으로 성인 여부를 확인해요.</Text>
          <ConsentRow document="terms" checked={terms} onToggle={toggleTerms} />
          <ConsentRow document="privacy" checked={privacy} onToggle={togglePrivacy} />
          <Link href={{ pathname: '/signup-documents/[document]', params: { document: 'sensitive' } }} asChild>
            <Pressable accessibilityRole="link" style={styles.group}>
              <View style={styles.choice}>
                <Ionicons name={sensitive ? 'checkmark-circle' : 'document-text-outline'} size={22} color={sensitive ? COLORS.mark : COLORS.sub} />
              </View>
              <View style={styles.groupText}>
                <Text style={styles.label}>{signupDocuments.sensitive.title}</Text>
                <Text style={styles.status}>{sensitive ? '필수 항목 동의 완료' : '필수 1개 · 선택 1개'}</Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={COLORS.sub} />
            </Pressable>
          </Link>
        </ScrollView>
        <View style={styles.footer}>
          <Button label="본인인증으로 계속" disabled={!terms || !privacy || !sensitive} onPress={() => {
            useAppStore.getState().setSensitiveConsent(draft);
            onContinue();
          }} />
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
  row: { flexDirection: 'row', minHeight: 56 },
  choice: { width: 44, alignItems: 'center', justifyContent: 'center' },
  group: { flexDirection: 'row', alignItems: 'center', minHeight: 72, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.line },
  groupText: { flex: 1, paddingVertical: SPACE.m },
  status: { ...TYPE.supporting, color: COLORS.sub, marginTop: SPACE.xs },
  label: { ...TYPE.label, flex: 1, color: COLORS.ink },
  details: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: SPACE.s, gap: SPACE.s },
  footer: { flexDirection: 'row', paddingHorizontal: SPACE.xl, paddingVertical: SPACE.l },
});
