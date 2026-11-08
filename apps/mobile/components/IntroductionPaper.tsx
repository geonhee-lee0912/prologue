import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS as c, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';

/** 가입 시 작성하고 홈에서도 다시 보는 소개 편지의 프로필 부분. */
export function IntroductionPaper({ photo, age, children }: { photo: ReactNode; age: number; children: ReactNode }) {
  return <View style={s.paper}>
    <View style={s.photo}>{photo}</View>
    <View style={s.identity}>
      <Text style={s.age}>만 {age}세 · 남성</Text>
      <Text style={s.note}>소개에 쓸 이름은 첫 편지를 준비할 때 정해요.</Text>
    </View>
    <View style={s.content}>{children}</View>
  </View>;
}

const s = StyleSheet.create({
  paper: { backgroundColor: c.bg, paddingTop: SPACE.l, gap: SPACE.l },
  photo: { alignItems: 'stretch' }, identity: { alignItems: 'center', gap: SPACE.xs },
  age: { ...TYPE.title, color: c.ink }, note: { ...TYPE.caption, color: c.sub, textAlign: 'center' },
  content: { marginTop: SPACE.s, paddingTop: SPACE.s, gap: SPACE.xs, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line },
});
