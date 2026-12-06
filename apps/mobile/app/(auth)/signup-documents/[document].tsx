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
  if (document !== 'terms' && document !== 'privacy' && document !== 'sensitive' && document !== 'advertising') return <Redirect href={consentPage} />;
  const goBack = () => router.canGoBack() ? router.back() : router.replace(consentPage);
  const { title, summary } = signupDocuments[document];

  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.screen}>
        <Header title="약관 상세" onBack={goBack} />
        <ScrollView contentContainerStyle={styles.body}>
          <Text accessibilityRole="header" style={styles.title}>{title}</Text>
          <Text style={styles.note}>미리보기용 요약</Text>
          <Text style={styles.summary}>{summary}</Text>
          {document === 'sensitive' && signupDocuments.sensitive.sections.map(section => (
            <View key={section.title} style={styles.section}>
              <Text accessibilityRole="header" style={styles.sectionTitle}>{section.title}</Text>
              <Text style={styles.description}>{section.body}</Text>
            </View>
          ))}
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
  section: { marginTop: SPACE.xl },
  sectionTitle: { ...TYPE.heading, color: COLORS.ink },
  description: { ...TYPE.body, color: COLORS.sub, marginTop: SPACE.s },
});
