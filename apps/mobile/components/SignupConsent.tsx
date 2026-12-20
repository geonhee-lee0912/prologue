import { Ionicons } from '@expo/vector-icons';
import { Link } from 'expo-router';
import { useAppStore } from '../state/app-store';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { COLORS, SPACE, TYPE } from '../theme/tokens';
import { signupDocumentIds, signupDocuments, type SignupDocument } from '../domain/signup-documents';
import { Text } from './AppText';
import { Button, Header, Screen } from './ui';

type RowProps = {
  document: keyof typeof signupDocuments;
  checked: boolean;
  onToggle: () => void;
};

function ConsentRow({ document, checked, onToggle }: RowProps) {
  const { title: label, required } = signupDocuments[document];
  const kind = required ? '필수' : '선택';
  return (
    <View style={styles.item}>
      <View style={styles.row}>
        <Pressable accessibilityRole="checkbox" accessibilityLabel={`${kind}, ${label}`}
          aria-checked={checked} accessibilityState={{ checked }} onPress={onToggle} style={styles.choice}>
          <Ionicons name={checked ? 'checkbox' : 'square-outline'} size={22} color={checked ? COLORS.mark : COLORS.sub} />
        </Pressable>
        <Link href={{ pathname: '/signup-documents/[document]', params: { document, from: 'signup' } }} asChild>
          <Pressable accessibilityRole="link" accessibilityLabel={`${label} 상세 보기`} style={styles.details}>
            <Text style={styles.label}><Text style={styles.kind}>{kind}  </Text>{label}</Text>
            <Ionicons name="chevron-forward" size={20} color={COLORS.sub} />
          </Pressable>
        </Link>
      </View>
    </View>
  );
}

type SignupConsentProps = {
  onBack: () => void;
  onContinue: () => void;
  identityCancelled?: boolean;
};

export function SignupConsent({ onBack, onContinue, identityCancelled = false }: SignupConsentProps) {
  // 체크한 항목은 본인인증을 마칠 때 서버에 동의로 남긴다(signupConsents). 상세 문안은 검토 중인 초안 버전으로 기록한다.
  const selected = useAppStore(s => s.signupChecked);
  const setSelected = useAppStore(s => s.setSignupChecked);
  const all = selected.length === signupDocumentIds.length;
  const requiredAgreed = signupDocumentIds.every(id => !signupDocuments[id].required || selected.includes(id));
  const aggregate = all || (selected.length > 0 ? 'mixed' : false);
  function toggle(id: SignupDocument) {
    setSelected(selected.includes(id) ? selected.filter(item => item !== id) : [...selected, id]);
  }
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.screen}>
        <Header title="약관 동의" onBack={onBack} />
        <ScrollView contentContainerStyle={styles.body}>
          <Text accessibilityRole="header" style={styles.title}>{'가입에 필요한 약관을\n확인해 주세요'}</Text>
          <Text style={styles.intro}>동의 후 본인인증으로 성인 여부를 확인해요.</Text>
          <Pressable accessibilityRole="checkbox" accessibilityLabel="모두 동의, 선택 항목 포함"
            aria-checked={aggregate} accessibilityState={{ checked: aggregate }}
            onPress={() => setSelected(all ? [] : signupDocumentIds)} style={styles.all}>
            <View style={styles.choice}>
              <Ionicons name={all ? 'checkbox' : selected.length ? 'remove-circle-outline' : 'square-outline'}
                size={22} color={selected.length ? COLORS.mark : COLORS.sub} />
            </View>
            <Text style={styles.allTitle}>모두 동의</Text>
            <Text style={styles.hint}>선택 항목 포함</Text>
          </Pressable>
          {signupDocumentIds.map(id => (
            <ConsentRow key={id} document={id} checked={selected.includes(id)} onToggle={() => toggle(id)} />
          ))}
        </ScrollView>
        {identityCancelled && <Text style={styles.cancelHint} accessibilityLiveRegion="polite">본인인증을 취소했어요. 체크한 약관은 그대로예요.</Text>}
        <View style={styles.footer}>
          <Button label={identityCancelled ? '본인인증 다시 시작' : '본인인증으로 계속'} disabled={!requiredAgreed} onPress={() => {
            useAppStore.getState().confirmSignupConsent(selected.includes('advertising'));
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
  all: { flexDirection: 'row', alignItems: 'center', minHeight: 56, backgroundColor: COLORS.fill, borderRadius: 12, marginBottom: SPACE.s },
  allTitle: { ...TYPE.label, color: COLORS.ink },
  hint: { ...TYPE.caption, color: COLORS.sub, marginLeft: SPACE.s },
  item: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.line },
  row: { flexDirection: 'row', minHeight: 56 },
  choice: { width: 44, alignItems: 'center', justifyContent: 'center' },
  label: { ...TYPE.label, flex: 1, color: COLORS.ink },
  kind: { ...TYPE.supporting, color: COLORS.sub },
  details: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingVertical: SPACE.s, gap: SPACE.s },
  footer: { flexDirection: 'row', paddingHorizontal: SPACE.xl, paddingVertical: SPACE.l },
  cancelHint: { ...TYPE.supporting, color: COLORS.sub, paddingHorizontal: SPACE.xl, paddingTop: SPACE.s },
});
