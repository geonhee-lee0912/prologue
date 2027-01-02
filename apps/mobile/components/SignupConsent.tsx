import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { signupDocumentIds, signupDocuments, type SignupDocument } from '../domain/signup-documents';
import { useAppStore } from '../state/app-store';
import { GUTTER, SPACE } from '../theme/tokens';
import { AgreeAll, AgreeRow, BottomCTA, Button, PageTitle } from './ds';
import { Header, Screen } from './ui';

type SignupConsentProps = {
  onBack: () => void;
  onContinue: () => void;
  identityCancelled?: boolean;
};

/** 약관 동의 — 회색 상자 "모두 동의" 아래 줄 체크 목록 (디자인 시스템 동의 목록) */
export function SignupConsent({ onBack, onContinue, identityCancelled = false }: SignupConsentProps) {
  // 체크한 항목은 본인인증을 마칠 때 서버에 동의로 남긴다(signupConsents). 상세 문안은 검토 중인 초안 버전으로 기록한다.
  const router = useRouter();
  const selected = useAppStore(s => s.signupChecked);
  const setSelected = useAppStore(s => s.setSignupChecked);
  const all = selected.length === signupDocumentIds.length;
  const requiredAgreed = signupDocumentIds.every(id => !signupDocuments[id].required || selected.includes(id));
  function toggle(id: SignupDocument) {
    setSelected(selected.includes(id) ? selected.filter(item => item !== id) : [...selected, id]);
  }
  return (
    <Screen edges={['top']}>
      <View style={styles.screen}>
        <Header title="약관 동의" onBack={onBack} />
        <ScrollView contentContainerStyle={styles.scroll}>
          <PageTitle size="hero" title={'가입에 필요한 약관을\n확인해 주세요'} description="동의 후 본인인증으로 성인 여부를 확인해요." />
          <View style={styles.list}>
            <AgreeAll label="모두 동의" hint="선택 항목 포함" checked={all} mixed={!all && selected.length > 0}
              onPress={() => setSelected(all ? [] : signupDocumentIds)} />
            <View style={styles.rows}>
              {signupDocumentIds.map(id => {
                const { title, required } = signupDocuments[id];
                return <AgreeRow key={id} prefix={required ? '필수' : '선택'} label={title} checked={selected.includes(id)}
                  onToggle={() => toggle(id)} openLabel={`${title} 상세 보기`}
                  onOpen={() => router.push({ pathname: '/signup-documents/[document]', params: { document: id, from: 'signup' } })} />;
              })}
            </View>
          </View>
        </ScrollView>
        <BottomCTA above={identityCancelled ? '본인인증을 취소했어요. 체크한 약관은 그대로예요.' : undefined}>
          <Button label={identityCancelled ? '본인인증 다시 시작' : '본인인증으로 계속'} disabled={!requiredAgreed} onPress={() => {
            useAppStore.getState().confirmSignupConsent(selected.includes('advertising'));
            onContinue();
          }} />
        </BottomCTA>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  scroll: { paddingBottom: SPACE.xl },
  list: { paddingHorizontal: GUTTER.cta, gap: SPACE.s },
  rows: { gap: SPACE.xs },
});
