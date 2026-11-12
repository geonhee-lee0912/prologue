import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../components/AppText';
import { Header, Screen } from '../components/ui';
import { SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';

export default function Shop() {
  const router = useRouter();
  const t = useTheme();
  return (
    <Screen edges={['top', 'bottom']}>
      <Header title="상점" onBack={() => router.canGoBack() ? router.back() : router.replace('/friends')} />
      <ScrollView contentContainerStyle={styles.content}>
        <View style={[styles.product, { borderColor: t.line }]}>
          <View style={styles.titleRow}>
            <Text style={[TYPE.label, { color: t.ink }]}>월 이용권</Text>
            <Text style={[TYPE.caption, { color: t.sub }]}>준비 중</Text>
          </View>
          <Text style={[TYPE.supporting, { color: t.sub }]}>갈피와 자유롭게 대화를 이어가요.</Text>
        </View>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: SPACE.l },
  product: { gap: SPACE.s, paddingVertical: SPACE.m, borderBottomWidth: StyleSheet.hairlineWidth },
  titleRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
});
