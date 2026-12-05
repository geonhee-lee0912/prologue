import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { GalpiAvatar } from '../../components/GalpiAvatar';
import { Button, Header, Screen } from '../../components/ui';
import { SPACE, TYPE } from '../../theme/tokens';
import { useTheme } from '../../theme/use-theme';

export default function GalpiProfileScreen() {
  const router = useRouter();
  const t = useTheme();
  return (
    <Screen edges={['top', 'bottom']}>
      <Header title="갈피 프로필" onBack={() => router.canGoBack() ? router.back() : router.replace('/friends')} />
      <View style={styles.profile}>
        <GalpiAvatar size={104} radius={26} />
        <Text style={[TYPE.heading, { color: t.ink }]}>갈피</Text>
        <Text style={[TYPE.body, { color: t.sub }]}>나를 알아가며 어울리는 사람을 소개하는 AI 친구</Text>
      </View>
      <View style={styles.actions}>
        <Button label="갈피의 방" variant="secondary" onPress={() => router.push('/galpi/room')} />
        <Button label="대화하기" onPress={() => router.dismissTo('/galpi/chat')} />
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  profile: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: SPACE.s, paddingHorizontal: SPACE.l },
  actions: { flexDirection: 'row', gap: SPACE.s, padding: SPACE.l },
});
