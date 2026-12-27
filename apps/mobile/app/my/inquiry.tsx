import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text, TextInput } from '../../components/AppText';
import { SettingsGroup, SettingsPage } from '../../components/SettingsList';
import { Button } from '../../components/ui';
import { COLORS, SPACE, TYPE } from '../../theme/tokens';
import { Ionicons } from '@expo/vector-icons';

const KINDS = {
  service: { title: '서비스 이용 문의', group: '어떤 도움이 필요하신가요?', placeholder: '궁금한 점을 적어 주세요.' },
  explanation: { title: '소개 결정 설명 요청', group: '어떤 소개에 대해 궁금하신가요?', placeholder: '소개를 받은 시점과 설명을 원하는 점을 적어 주세요.' },
  login: { title: '가입·로그인 문의', group: '어떤 점이 어려우세요?', placeholder: '어느 계정을 골랐는지, 어디에서 막혔는지 적어 주세요.' },
  account: { title: '계정 정지 문의', group: '어떤 점을 다시 확인할까요?', placeholder: '다시 확인이 필요한 점을 적어 주세요.' },
};

export default function Inquiry() {
  const { kind } = useLocalSearchParams<{kind?: string}>();
  const { title, group, placeholder } = KINDS[kind === 'account' || kind === 'login' || kind === 'explanation' ? kind : 'service'];
  const router = useRouter();
  const [body, setBody] = useState('');
  const [submitted, setSubmitted] = useState(false);
  const close = () => router.canGoBack() ? router.back() : router.replace(kind === 'account' ? '/a03-login?mode=login&notice=suspended' : kind === 'login' ? '/a03-login?mode=login' : '/my/help');
  return <SettingsPage title={title} back={close}>
    {submitted ? <View style={styles.body}>
      <Ionicons name="checkmark-circle-outline" size={32} color={COLORS.mark} />
      <Text accessibilityRole="header" style={TYPE.heading}>요청 미리보기를 마쳤어요</Text>
      <Text style={styles.hint}>미리보기에서는 운영팀에 전송되지 않아요.</Text>
      <Button label="돌아가기" onPress={close} />
    </View> : <SettingsGroup title={group}>
      <TextInput accessibilityLabel="문의 내용" value={body} onChangeText={setBody}
        multiline maxLength={500} textAlignVertical="top" style={styles.input}
        placeholder={placeholder} />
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
