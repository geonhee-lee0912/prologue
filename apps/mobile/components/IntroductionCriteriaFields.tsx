import { StyleSheet, View } from 'react-native';
import type { IntroductionCriteria } from '../domain/introduction-criteria';
import { validAgeRange } from '../domain/signup-profile';
import { COLORS, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';
import { AreaSelect, Check, Choices, Field, Input } from './ProfileFields';

export function IntroductionCriteriaFields({ value, update }: {
  value: IntroductionCriteria;
  update: (changes: Partial<IntroductionCriteria>) => void;
}) {
  return <View style={styles.fields}>
    <Field title="만나기 편한 지역">
      {!!value.meetingAreas.length && <Choices columns={2} options={value.meetingAreas} selected={value.meetingAreas}
        onSelect={area => update({ meetingAreas: value.meetingAreas.filter(item => item !== area) })} />}
      <AreaSelect label="만남 지역 추가" onSelect={area => update({ meetingAreas: [...new Set([...value.meetingAreas, area])] })} />
    </Field>
    <Field title="장거리 연애">
      <Choices columns={1} options={['괜찮아요', '상황에 따라 달라요', '어려워요']} selected={value.longDistance}
        onSelect={option => update({ longDistance: option === value.longDistance ? '' : option })} />
    </Field>
    <Field title="소개받고 싶은 성별">
      <Choices columns={2} options={['여성', '남성']} selected={value.targetGender}
        onSelect={option => update({ targetGender: option === value.targetGender ? '' : option })} />
    </Field>
    <Field title="소개받고 싶은 나이">
      <Check label="나이는 크게 상관없어요" value={value.anyAge} onChange={anyAge => update({ anyAge })} />
      {!value.anyAge && <View style={styles.ages}>
        <Input accessibilityLabel="최소 만 나이" keyboardType="number-pad" maxLength={3} style={styles.input}
          placeholder="최소 만 나이" value={value.minAge} onChangeText={minAge => update({ minAge })} />
        <Text style={styles.note}>~</Text>
        <Input accessibilityLabel="최대 만 나이" keyboardType="number-pad" maxLength={3} style={styles.input}
          placeholder="최대 만 나이" value={value.maxAge} onChangeText={maxAge => update({ maxAge })} />
      </View>}
      {!validAgeRange(value) && <Text accessibilityLiveRegion="polite" style={styles.error}>만 19세 이상으로, 작은 나이부터 입력해 주세요.</Text>}
    </Field>
  </View>;
}

const styles = StyleSheet.create({
  fields: { gap: SPACE.xl },
  ages: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  input: { flex: 1, minWidth: 0 },
  note: { ...TYPE.supporting, color: COLORS.sub },
  error: { ...TYPE.caption, color: COLORS.danger },
});
