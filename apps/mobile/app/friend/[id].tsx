import { Redirect, useLocalSearchParams, useRouter } from 'expo-router';
import { Empty, Header, Screen } from '../../components/ui';
import { connectedFriendProfile } from '../../domain/letters';
import { useAppStore } from '../../state/app-store';

export default function FriendProfileScreen() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id: string }>();
  const letterId = useAppStore(state => {
    const connection = state.connections.find(room => room.id === id);
    return connection && connectedFriendProfile(connection, state.letters) ? connection.letterId : null;
  });

  const close = () => router.canGoBack() ? router.back() : router.replace('/friends');
  if (letterId) return <Redirect href={{ pathname: '/letter/[id]', params: { id: letterId } }} />;
  return (
    <Screen edges={['top', 'bottom']}>
      <Header title="소개 프로필" onBack={close} />
      <Empty text="지금은 이 소개 프로필을 볼 수 없어요." />
    </Screen>
  );
}
