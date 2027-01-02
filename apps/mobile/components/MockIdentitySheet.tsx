import { isBirthDate } from '@prologue/shared';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import type { MockIdentityInput } from '../lib/identity-verification';
import { COLORS, GUTTER, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';
import { Choices, Field, Input } from './ProfileFields';
import { BottomCTA, Button } from './ds';
import { Header, Screen } from './ui';

const GENDERS = { 여성: 'female', 남성: 'male' } as const;

/**
 * 모의 본인인증 (개발 빌드 전용) — 실제 업체 화면 자리. 운영 빌드에서는 이 화면을 만들지 않는다 (가입 연결 설계 6.3)
 * 같은 이름·출생연도·성별이면 서버는 같은 사람으로 본다. 생년월일은 만 나이를 세는 데 쓴다.
 */
export function MockIdentitySheet({ busy, error, onBack, onDone }: {
  busy?: boolean;
  /** 연결 실패 안내 — 입력은 그대로 두고 다시 시도한다 */
  error?: string | null;
  onBack: () => void;
  onDone: (input: MockIdentityInput) => void;
}) {
  const [name, setName] = useState('');
  const [digits, setDigits] = useState('');
  const [gender, setGender] = useState<keyof typeof GENDERS | ''>('');
  const birthDate = `${digits.slice(0, 4)}-${digits.slice(4, 6)}-${digits.slice(6, 8)}`;
  const ready = !!name.trim() && digits.length === 8 && isBirthDate(birthDate) && Number(digits.slice(0, 4)) > 1900 && !!gender;
  return (
    <Screen edges={['top']}>
      <View style={styles.screen}>
        <Header title="모의 본인인증 (개발용)" onBack={onBack} />
        <ScrollView contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled">
          <Text style={styles.note}>실제 본인인증 업체 화면 대신 쓰는 개발용 화면이에요. 같은 이름·출생연도·성별이면 같은 사람으로 봐요.</Text>
          <Field title="이름"><Input value={name} onChangeText={setName} placeholder="예: 지은" /></Field>
          <Field title="생년월일">
            <Input value={digits} onChangeText={text => setDigits(text.replace(/\D/g, '').slice(0, 8))} placeholder="예: 19950517" keyboardType="number-pad" />
          </Field>
          <Field title="성별">
            <Choices columns={2} options={Object.keys(GENDERS)} selected={gender} onSelect={option => setGender(option as keyof typeof GENDERS)} />
          </Field>
        </ScrollView>
        <BottomCTA above={error ?? undefined}>
          <Button label={error ? '다시 시도' : '인증 끝내기'} disabled={!ready} loading={busy}
            onPress={() => gender && onDone({ name: name.trim(), birthDate, gender: GENDERS[gender] })} />
        </BottomCTA>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' },
  body: { paddingHorizontal: GUTTER.screen, paddingTop: SPACE.s, paddingBottom: SPACE.xl, gap: SPACE.l },
  note: { ...TYPE.supporting, color: COLORS.sub },
});
