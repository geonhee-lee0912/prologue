import type { GalpiMemoryDto } from '@prologue/shared';
import { StyleSheet, View } from 'react-native';
import { RADIUS, SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';
import { Button, Sheet } from './ds';

/**
 * 기억 빼기 확인 — 빼면 그 문장이 나온 내 대화 말도 서버에서 지워지고 되돌릴 수 없다(갈피 AI 엔진 3.6).
 * 보내는 중에는 "기억 빼기"가 다시 반응하지 않는다 (설계 2026-12-20 내 서고 화면)
 */
export function ForgetMemorySheet({ memory, busy, failed, onForget, onKeep }: {
  memory: GalpiMemoryDto; busy: boolean; failed: boolean; onForget: () => void; onKeep: () => void;
}) {
  const t = useTheme();
  return <Sheet visible onClose={onKeep} title="이 기억을 뺄까요?"
    footer={<>
      <Button kind="secondary" label="그대로 두기" onPress={onKeep} />
      <Button kind="danger" label="기억 빼기" loading={busy} onPress={onForget} />
    </>}>
    <View style={styles.body}>
      <View style={[styles.quote, { backgroundColor: t.fill }]}><Text style={[TYPE.body, { color: t.ink }]}>{memory.text}</Text></View>
      <Text style={[TYPE.supporting, { color: t.sub }]}>빼면 이 이야기가 나온 내 대화도 함께 지워지고, 되돌릴 수 없어요. 같은 대화에서 나온 다른 기억도 함께 빠질 수 있어요. 갈피는 앞으로의 소개에 이 이야기를 쓰지 않아요.</Text>
      {failed && <Text accessibilityLiveRegion="polite" style={[TYPE.supporting, { color: t.danger }]}>빼지 못했어요. 잠시 뒤 다시 시도해 주세요.</Text>}
    </View>
  </Sheet>;
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: SPACE.xl, gap: SPACE.m },
  quote: { borderRadius: RADIUS.m, padding: SPACE.l },
});
