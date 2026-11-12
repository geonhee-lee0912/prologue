import { useLocalSearchParams, useRouter } from 'expo-router';
import { ScrollView } from 'react-native';
import { LetterView } from '../../components/LetterView';
import { Empty, Header, Screen } from '../../components/ui';
import { connectedFriendProfile } from '../../domain/letters';
import { useAppStore } from '../../state/app-store';
import { SPACE } from '../../theme/tokens';

export default function FriendProfileScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const profile = useAppStore(state => connectedFriendProfile(
    state.connections.find(connection => connection.id === id), state.letters,
  ));

  return (
    <Screen edges={['top', 'bottom']}>
      <Header title="소개 프로필" onBack={() => router.canGoBack() ? router.back() : router.replace('/friends')} />
      {profile ? (
        <ScrollView contentContainerStyle={{ padding: SPACE.l }}>
          <LetterView profile={profile} />
        </ScrollView>
      ) : <Empty text="지금은 이 소개 프로필을 볼 수 없어요." />}
    </Screen>
  );
}
