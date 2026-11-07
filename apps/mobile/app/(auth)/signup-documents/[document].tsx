import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../../components/AppText';
import { Header, Screen } from '../../../components/ui';
import { signupDocuments } from '../../../domain/signup-documents';
import { COLORS, SPACE, TYPE } from '../../../theme/tokens';

export default function SignupDocumentScreen() {
  const router = useRouter();
  const { document } = useLocalSearchParams<{ document: string }>();
  const consentPage = { pathname: '/a03-login', params: { mode: 'signup' } } as const;
  if (document !== 'terms' && document !== 'privacy' && document !== 'sensitive') return <Redirect href={consentPage} />;
  const { title, summary } = signupDocuments[document];

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.screen}>
        <Header title="약관 상세" onBack={() => router.canGoBack() ? router.back() : router.replace(consentPage)} />
        <ScrollView contentContainerStyle={styles.body}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <Text style={styles.note}>미리보기용 요약</Text>
          <Text style={styles.summary}>{summary}</Text>
        </ScrollView>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  body: { paddingHorizontal: SPACE.xl, paddingTop: 40, paddingBottom: SPACE.xl },
  title: { ...TYPE.hero, color: COLORS.ink },
  note: { ...TYPE.supporting, color: COLORS.sub, marginTop: SPACE.s },
  summary: { ...TYPE.body, color: COLORS.ink, marginTop: SPACE.xl },
});
