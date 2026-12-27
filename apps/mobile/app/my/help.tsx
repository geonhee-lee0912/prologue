import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { SettingsGroup, SettingsPage, SettingsRow } from '../../components/SettingsList';
import { signupDocumentIds, signupDocuments } from '../../domain/signup-documents';
import { GUTTER, RADIUS, COLORS, SPACE, TYPE } from '../../theme/tokens';
import { Ionicons } from '@expo/vector-icons';

const questions = [
  { title: '내 사진은 누가 보나요?', answer: '갈피가 소개한 한 분에게 첫 편지의 우표로 대표 사진이 보여요. 추가 사진과 전체 프로필은 두 분이 모두 공개에 동의하면 열려요.' },
  { title: '소개를 잠시 쉬고 싶어요', answer: '설정의 ‘소개 기준과 쉬기’에서 쉬기를 켤 수 있어요. 이미 받은 편지에는 원래 기한까지 답할 수 있고, 연결된 대화와 약속도 이어져요.' },
  { title: '소개 기준은 어디서 바꾸나요?', answer: '만나기 편한 지역, 장거리 연애, 소개받고 싶은 성별과 나이는 설정의 ‘소개 기준과 쉬기’에서 바꿔요. 재직·연 소득처럼 인증한 조건을 소개 기준으로 쓸지는 ‘조건 정보’에서 골라요.' },
  { title: '연결권 만료일을 알고 싶어요', answer: '설정의 ‘내 연결권’에서 종류와 만료일을 확인할 수 있어요. 돌려받은 권에도 원래 만료일이 적용돼요.' },
  { title: '대화를 일찍 끝내면 연결권은 어떻게 되나요?', answer: '연결권이 아직 예약 중일 때 직접 연결을 끝내면 본인의 권 한 장을 사용해요. 상대가 예약한 권은 원래 만료일까지 돌려받아요. 특별 연결권으로 초대받은 사람에게는 차감할 권이 없어요. 차단·신고로 종료된 경우에는 별도로 확인해요.' },
];
export default function Help() {
  const router = useRouter();
  const [opened, setOpened] = useState<string | null>(null);
  return <SettingsPage title="고객센터·약관" back={() => router.canGoBack() ? router.back() : router.replace('/settings')}>
    <SettingsGroup title="자주 묻는 질문">
      {questions.map(q => <View key={q.title}>
        <Pressable accessibilityRole="button" accessibilityState={{ expanded: opened === q.title }}
          style={styles.row} onPress={() => setOpened(opened === q.title ? null : q.title)}>
          <Text style={styles.question}>{q.title}</Text>
          <Ionicons name={opened === q.title ? 'chevron-up' : 'chevron-down'} size={16} color={COLORS.placeholder} />
        </Pressable>
        {opened === q.title && <Text style={styles.answer}>{q.answer}</Text>}
      </View>)}
    </SettingsGroup>
    <SettingsGroup title="문의">
      <SettingsRow label="서비스 이용 문의" onPress={() => router.push('/my/inquiry')} />
    </SettingsGroup>
    <SettingsGroup title="약관과 동의">
      <SettingsRow label="개인정보 처리방침" onPress={() => router.push('/my/privacy-policy')} />
      {signupDocumentIds.map(id => <SettingsRow key={id} label={signupDocuments[id].title}
        onPress={() => router.push({ pathname: '/signup-documents/[document]', params: { document: id } })} />)}
    </SettingsGroup>
  </SettingsPage>;
}
const styles = StyleSheet.create({
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: SPACE.m, paddingHorizontal: GUTTER.screen, paddingVertical: SPACE.l },
  question: { ...TYPE.body, color: COLORS.ink, flex: 1 },
  answer: { ...TYPE.supporting, color: COLORS.sub, backgroundColor: COLORS.fill, borderRadius: RADIUS.l, padding: SPACE.l, marginHorizontal: GUTTER.screen, marginBottom: SPACE.s },
});
