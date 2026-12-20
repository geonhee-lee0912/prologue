import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { MockIdentityInput } from '../lib/identity-verification';
import { COLORS, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';
import { Choices, Field, Input } from './ProfileFields';
import { Button, Header, Screen } from './ui';

const GENDERS = { 여성: 'female', 남성: 'male' } as const;

/**
 * 모의 본인인증 (개발 빌드 전용) — 실제 업체 화면 자리. 운영 빌드에서는 이 화면을 만들지 않는다 (가입 연결 설계 6.3)
 * 같은 이름·출생연도·성별이면 서버는 같은 사람으로 본다.
 */
export function MockIdentitySheet({ busy, error, onBack, onDone }: {
  busy?: boolean;
  /** 연결 실패 안내 — 입력은 그대로 두고 다시 시도한다 */
  error?: string | null;
  onBack: () => void;
  onDone: (input: MockIdentityInput) => void;
}) {
  const [name, setName] = useState('');
  const [birthYear, setBirthYear] = useState('');
  const [gender, setGender] = useState<keyof typeof GENDERS | ''>('');
  const year = Number(birthYear);
  const ready = !!name.trim() && /^\d{4}$/.test(birthYear) && year > 1900 && !!gender;
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={styles.screen}>
        <Header title="모의 본인인증 (개발용)" onBack={onBack} />
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={styles.note}>실제 본인인증 업체 화면 대신 쓰는 개발용 화면이에요. 같은 이름·출생연도·성별이면 같은 사람으로 봐요.</Text>
          <Field title="이름"><Input value={name} onChangeText={setName} placeholder="예: 지은" /></Field>
          <Field title="출생연도">
            <Input value={birthYear} onChangeText={text => setBirthYear(text.replace(/\D/g, '').slice(0, 4))} placeholder="예: 1995" keyboardType="number-pad" />
          </Field>
          <Field title="성별">
            <Choices columns={2} options={Object.keys(GENDERS)} selected={gender} onSelect={option => setGender(option as keyof typeof GENDERS)} />
          </Field>
        </ScrollView>
        {error && <Text style={styles.error} accessibilityLiveRegion="polite">{error}</Text>}
        <View style={styles.footer}>
          <Button label={error ? '다시 시도' : '인증 끝내기'} disabled={!ready || busy}
            onPress={() => gender && onDone({ name: name.trim(), birthYear: year, gender: GENDERS[gender] })} />
        </View>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  body: { paddingHorizontal: SPACE.xl, paddingTop: SPACE.xl, paddingBottom: SPACE.xl, gap: SPACE.l },
  note: { ...TYPE.supporting, color: COLORS.sub },
  footer: { paddingHorizontal: SPACE.xl, paddingBottom: SPACE.l },
  error: { ...TYPE.supporting, color: COLORS.ink, paddingHorizontal: SPACE.xl, paddingBottom: SPACE.s },
});
