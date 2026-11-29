import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../components/AppText';
import { SettingsGroup, SettingsPage } from '../../components/SettingsList';
import { Button } from '../../components/ui';
import { COLORS, SPACE, TYPE } from '../../theme/tokens';
import { Ionicons } from '@expo/vector-icons';

export default function Inquiry() {
  const { kind } = useLocalSearchParams<{kind?: string}>();
  const explanation = kind === 'explanation';
  const router = useRouter();
  const [body, setBody] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const close = () => router.canGoBack() ? router.back() : router.replace('/my/help');
  const title = explanation ? '소개 결정 설명 요청' : '서비스 이용 문의';
  return <SettingsPage title={title} back={close}>
    {submitted ? <View style={styles.body}>
      <Ionicons name="checkmark-circle-outline" size={32} color={COLORS.mark} />
      <Text accessibilityRole="header" style={TYPE.heading}>요청 미리보기를 마쳤어요</Text>
      <Text style={styles.hint}>미리보기에서는 운영팀에 전송되지 않아요.</Text>
      <Button label="돌아가기" onPress={close} />
    </View> : <SettingsGroup title={explanation ? '어떤 소개에 대해 궁금하신가요?' : '어떤 도움이 필요하신가요?'}>
      <TextInput accessibilityLabel="문의 내용" value={body} onChangeText={setBody}
        multiline maxLength={500} textAlignVertical="top" style={styles.input}
        placeholder={explanation ? '소개를 받은 시점과 설명을 원하는 점을 적어 주세요.' : '궁금한 점을 적어 주세요.'} />
      <Text style={styles.hint}>연락처나 상대방의 개인정보는 적지 말아 주세요.</Text>
      <View style={styles.submit}><Button label="요청 미리보기" disabled={!body.trim()}
        onPress={() => { setBody(''); setSubmitted(true); }} /></View>
    </SettingsGroup>}
  </SettingsPage>;
}
const styles = StyleSheet.create({
  body: { padding: SPACE.xl, gap: SPACE.l },
  input: { ...TYPE.body, minHeight: 132, borderRadius: 12, borderWidth: 1, borderColor: COLORS.line, padding: SPACE.m, color: COLORS.ink },
  hint: { ...TYPE.supporting, color: COLORS.sub, marginVertical: SPACE.s },
  submit: { flexDirection: 'row', marginTop: SPACE.m },
});
