/**
 * @screen 내 편지 미리보기 — 앱 IA v2 3.1 ① "상대에게는 이렇게 소개돼요"
 * 진열되지 않는다는 안심 + 사진·정보를 다듬을 동기. 갈피에게 한 말은 실리지 않는다(하드룰 2).
 */
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { LetterView } from '../../components/LetterView';
import { IntroductionPaper } from '../../components/IntroductionPaper';
import { activityLine, introductionFacts, letterDetails } from '../../domain/signup-profile';
import { Header, IconButton, Screen } from '../../components/ui';
import { Photo } from '../../components/Photo';
import type { LetterProfile } from '../../domain/types';
import { useAppStore } from '../../state/app-store';
import { TYPE, SPACE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

export default function LetterPreviewScreen() {
  const t = useTheme();
  const router = useRouter();
  const userName = useAppStore((s) => s.userName);
  const me = useAppStore((s) => s.me);
  const saved = useAppStore((s) => s.signupProfile);
  const profile: LetterProfile = {
    name: userName,
    photoUri: saved?.photos[0] ?? null,
    ...me,
    why: '이 자리에는 갈피가 받는 분에게 맞춰 "왜 이 분인가"를 써요. 받는 사람마다 내용이 달라져요.',
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <Header title={saved ? '내 소개 프로필' : '내 편지 미리보기'} onBack={() => (router.canGoBack() ? router.back() : router.replace('/friends'))}
        right={saved && <IconButton name="pencil-outline" label="내 프로필 수정" onPress={() => router.push({ pathname: '/me/write-profile', params: { mode: 'edit' } })} />} />
      <ScrollView contentContainerStyle={styles.pad}>
        <Text style={[styles.note, { color: t.sub }]}>
          상대에게는 이렇게 소개돼요. 갈피에게 한 말은 그대로 실리지 않고, 조건 정보는 허락한 것만 담겨요.
        </Text>
        {saved ? <IntroductionPaper age={me.age} photo={<View style={styles.cover}>
          <Photo uri={saved.photos[0]} name="나" width={152} height={152} rounded={16} />
        </View>}>
          {!!saved.selfIntroduction && <Text style={[TYPE.body, { color: t.ink, marginBottom: SPACE.m }]}>{saved.selfIntroduction}</Text>}
          <Text style={TYPE.body}>{activityLine(saved)}</Text>
          <Text style={TYPE.supporting}>{saved.area}</Text>
          <Text style={[TYPE.supporting, { color: t.sub }]}>{introductionFacts(saved).join(' · ')}</Text>
          {letterDetails(saved).map((item, index) => <Text key={index} style={TYPE.supporting}>{item}</Text>)}
        </IntroductionPaper> : <LetterView profile={profile} />}
        {saved?.photos.slice(1).map(uri => <Photo key={uri} uri={uri} name={userName} height={240} />)}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  cover: { alignItems: 'center' },
  pad: { padding: SPACE.l, gap: SPACE.m },
  note: TYPE.supporting,
});
