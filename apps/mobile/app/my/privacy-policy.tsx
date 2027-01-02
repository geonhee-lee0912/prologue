import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { SettingsPage } from '../../components/SettingsList';
import { COLORS, GUTTER, SPACE, TYPE } from '../../theme/tokens';

/** 개인정보 처리방침 — 누구나 볼 수 있게 공개한다. 전문은 운영자 확인 뒤 싣는다 (HANDOFF '확인 못 한 것') */
export default function PrivacyPolicy() {
  const router = useRouter();
  return <SettingsPage title="개인정보 처리방침" back={() => router.canGoBack() ? router.back() : router.replace('/my/help')}>
    <View style={styles.body}>
      <Text style={styles.copy}>프롤로그가 어떤 개인정보를 왜 처리하고, 얼마나 보관하며, 누구에게 맡기는지 알려 드리는 문서예요.</Text>
      <Text style={styles.copy}>갈피의 소개가 어떤 기준과 절차로 정해지는지, 설명이나 다시 검토를 요청하는 방법도 함께 적어요.</Text>
      <Text style={styles.note}>전문은 출시 전에 이 자리에 실어요.</Text>
    </View>
  </SettingsPage>;
}

const styles = StyleSheet.create({
  body: { gap: SPACE.m, paddingHorizontal: GUTTER.screen, paddingVertical: SPACE.xl },
  copy: { ...TYPE.body, color: COLORS.ink },
  note: { ...TYPE.supporting, color: COLORS.sub },
});
