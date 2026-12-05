import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView } from 'react-native';
import { QuestionThread } from '../../components/QuestionThread';
import { Empty, Header, Screen } from '../../components/ui';
import { findNewsQuestion } from '../../mock/news-questions';

export default function NewsQuestionScreen() {
  const router = useRouter();
  const { id, answer } = useLocalSearchParams<{ id: string; answer?: string }>();
  const question = findNewsQuestion(id);
  const back = () => router.canGoBack() ? router.back() : router.replace('/friends?section=news');
  return <Screen edges={['top', 'bottom']}>
    <Header title="한 줄 질문" onBack={back} />
    {question ? <ScrollView keyboardShouldPersistTaps="handled">
      <QuestionThread key={question.id} question={question} openAnswer={answer} />
    </ScrollView> : <Empty text="질문을 찾을 수 없어요." />}
  </Screen>;
}
