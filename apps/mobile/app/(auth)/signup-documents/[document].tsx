import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/AppText';
import { Button, Header, Screen } from '../../../components/ui';
import { useAppStore } from '../../../state/app-store';
import { signupDocuments } from '../../../domain/signup-documents';
import { COLORS, SPACE, TYPE } from '../../../theme/tokens';

export default function SignupDocumentScreen() {
  const router = useRouter();
  const { document } = useLocalSearchParams<{ document: string }>();
  const consentPage = { pathname: '/a03-login', params: { mode: 'signup' } } as const;
  if (document !== 'terms' && document !== 'privacy' && document !== 'sensitive') return <Redirect href={consentPage} />;
  const goBack = () => router.canGoBack() ? router.back() : router.replace(consentPage);
  if (document === 'sensitive') return <SensitiveDocument onBack={goBack} />;
  const { title, summary } = signupDocuments[document];

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.screen}>
        <Header title="약관 상세" onBack={goBack} />
        <ScrollView contentContainerStyle={styles.body}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <Text style={styles.note}>미리보기용 요약</Text>
          <Text style={styles.summary}>{summary}</Text>
        </ScrollView>
      </View>
    </Screen>
  );
}

const choices = [
  { key: 'chat', label: '[필수] AI 대화 중 민감정보 처리',
    description: '대화에서 직접 언급한 종교, 건강, 정치적 견해 등의 정보를 갈피가 답변하는 데 사용해요. 대화 원문은 소개 상대에게 보이지 않아요.' },
  { key: 'profileReligion', label: '[선택] 내 프로필에 종교 저장',
    description: '원하면 종교 유무와 종류를 내 프로필에 저장할 수 있어요. 소개 편지에는 실리지 않아요. 건너뛰어도 가입과 갈피 대화를 이용할 수 있어요.' },
] as const;

function SensitiveDocument({ onBack }: { onBack: () => void }) {
  const saved = useAppStore(s => s.draftSensitiveConsent);
  const [selection, setSelection] = useState(saved);
  return <Screen edges={['top', 'bottom']}>
    <View style={styles.screen}>
      <Header title={signupDocuments.sensitive.title} onBack={onBack} />
      <ScrollView contentContainerStyle={styles.body}>
        {choices.map(({ key, label, description }) => <View key={key} style={styles.section}>
          <Pressable accessibilityRole="checkbox" accessibilityLabel={label} accessibilityState={{ checked: selection[key] }}
            onPress={() => setSelection(prev => ({ ...prev, [key]: !prev[key] }))} style={styles.checkRow}>
            <Ionicons name={selection[key] ? 'checkbox' : 'square-outline'} size={22} color={selection[key] ? COLORS.mark : COLORS.sub} />
            <Text style={styles.checkLabel}>{label}</Text>
          </Pressable>
          <Text style={styles.description}>{description}</Text>
        </View>)}
        <Text style={styles.note}>미리보기용 문안이에요. 이 화면의 선택은 앱 실행 중에만 유지돼요.</Text>
      </ScrollView>
      <View style={styles.footer}><Button label="선택 확인" onPress={() => {
        useAppStore.getState().setDraftSensitiveConsent(selection);
        onBack();
      }} /></View>
    </View>
  </Screen>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  body: { paddingHorizontal: SPACE.xl, paddingTop: 40, paddingBottom: SPACE.xl },
  title: { ...TYPE.hero, color: COLORS.ink },
  note: { ...TYPE.supporting, color: COLORS.sub, marginTop: SPACE.s },
  summary: { ...TYPE.body, color: COLORS.ink, marginTop: SPACE.xl },
  section: { marginBottom: SPACE.xl, paddingBottom: SPACE.xl, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: COLORS.line },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, minHeight: 44 },
  checkLabel: { ...TYPE.label, color: COLORS.ink, flex: 1 },
  description: { ...TYPE.body, color: COLORS.sub, marginTop: SPACE.xs },
  footer: { flexDirection: 'row', paddingHorizontal: SPACE.xl, paddingVertical: SPACE.l },
});
