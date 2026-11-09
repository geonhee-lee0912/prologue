import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import { COLORS as c, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';

/** 가입 시 작성하고 홈에서도 다시 보는 소개 편지의 프로필 부분. */
export function IntroductionPaper({ photo, photoTitle, age, children }: { photo: ReactNode; photoTitle?: string; age: number; children: ReactNode }) {
  return <View style={[s.paper, photoTitle && s.editorSpacing]}>
    <View style={s.photo}>
      <View style={s.meta}>
        {photoTitle && <Text accessibilityRole="header" style={s.label}>{photoTitle}</Text>}
        <Text style={s.age}>만 {age}세 · 남성</Text>
      </View>
      {photo}
    </View>
    <View style={photoTitle ? undefined : s.content}>{children}</View>
  </View>;
}

const s = StyleSheet.create({
  paper: { backgroundColor: c.bg, paddingTop: SPACE.l, gap: SPACE.l },
  editorSpacing: { paddingTop: SPACE.xl + SPACE.s, gap: SPACE.xl + SPACE.s },
  photo: { gap: SPACE.s },
  meta: { flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', flexWrap: 'wrap', gap: SPACE.s },
  label: { ...TYPE.heading, color: c.ink }, age: { ...TYPE.supporting, color: c.sub },
  content: { gap: SPACE.xs },
});
