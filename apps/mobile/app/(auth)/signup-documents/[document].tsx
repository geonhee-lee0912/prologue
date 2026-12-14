import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/AppText';
import { Button, Header, Screen } from '../../../components/ui';
import { signupDocuments } from '../../../domain/signup-documents';
import { useAppStore } from '../../../state/app-store';
import { COLORS, SPACE, TYPE } from '../../../theme/tokens';

export default function SignupDocumentScreen() {
  const router = useRouter();
  const { document, from } = useLocalSearchParams<{ document: string; from?: string }>();
  // 동의 버튼은 가입 중에만 — 설정·고객센터에서 열면 읽기만 한다 (동의는 각 화면의 스위치로 바꾼다)
  const signup = from === 'signup';
  const checked = useAppStore(s => s.signupChecked);
  const setChecked = useAppStore(s => s.setSignupChecked);
  const consentPage = { pathname: '/a03-login', params: { mode: 'signup', step: 'consent' } } as const;
  if (document !== 'terms' && document !== 'privacy' && document !== 'sensitive' && document !== 'advertising') return <Redirect href={consentPage} />;
  const goBack = () => router.canGoBack() ? router.back() : router.replace(consentPage);
  const { title, summary } = signupDocuments[document];
  const agreed = checked.includes(document);
  // 다 읽은 자리에서 바로 동의하고 목록으로 돌아간다. 이미 체크했으면 돌아가기만 한다
  const agreeAndBack = () => {
    if (!agreed) setChecked([...checked, document]);
    goBack();
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.screen}>
        <Header title="약관 상세" onBack={goBack} />
        <ScrollView contentContainerStyle={styles.body}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <Text style={styles.summary}>{summary}</Text>
          {document === 'sensitive' && signupDocuments.sensitive.sections.map(section => (
            <View key={section.title} style={styles.section}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>{section.title}</Text>
              <Text style={styles.description}>{section.body}</Text>
            </View>
          ))}
        </ScrollView>
        {signup && <View style={styles.footer}>
          <Button label={agreed ? '돌아가기' : '동의하고 돌아가기'} onPress={agreeAndBack} />
        </View>}
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  body: { paddingHorizontal: SPACE.xl, paddingTop: 40, paddingBottom: SPACE.xl },
  title: { ...TYPE.hero, color: COLORS.ink },
  summary: { ...TYPE.body, color: COLORS.ink, marginTop: SPACE.m },
  section: { marginTop: SPACE.xl },
  sectionTitle: { ...TYPE.heading, color: COLORS.ink },
  description: { ...TYPE.body, color: COLORS.sub, marginTop: SPACE.s },
  footer: { flexDirection: 'row', paddingHorizontal: SPACE.xl, paddingVertical: SPACE.l },
});
