import type { GalpiMemoryDto } from '@prologue/shared';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RADIUS, SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';
import { profileSheetEdges } from './profile-sheet-insets';

/**
 * 기억 빼기 확인 — 빼면 그 문장이 나온 내 대화 말도 서버에서 지워지고 되돌릴 수 없다(갈피 AI 엔진 3.6).
 * 보내는 중에는 "기억 빼기"가 다시 반응하지 않는다 (설계 2026-12-20 내 서고 화면)
 */
export function ForgetMemorySheet({ memory, busy, failed, onForget, onKeep }: {
  memory: GalpiMemoryDto; busy: boolean; failed: boolean; onForget: () => void; onKeep: () => void;
}) {
  const t = useTheme();
  return <Modal visible transparent animationType="slide" onRequestClose={onKeep}>
    <View style={styles.overlay}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onKeep} />
      <SafeAreaView accessibilityViewIsModal edges={profileSheetEdges} style={[styles.sheet, { backgroundColor: t.bg }]}>
        <Text accessibilityRole="header" style={[TYPE.heading, { color: t.ink }]}>이 기억을 뺄까요?</Text>
        <View style={[styles.quote, { backgroundColor: t.fill }]}><Text style={[TYPE.body, { color: t.ink }]}>{memory.text}</Text></View>
        <Text style={[TYPE.supporting, { color: t.sub }]}>빼면 이 이야기가 나온 내 대화도 함께 지워지고, 되돌릴 수 없어요. 같은 대화에서 나온 다른 기억도 함께 빠질 수 있어요. 갈피는 앞으로의 소개에 이 이야기를 쓰지 않아요.</Text>
        {failed && <Text accessibilityLiveRegion="polite" style={[TYPE.supporting, { color: t.danger }]}>빼지 못했어요. 잠시 뒤 다시 시도해 주세요.</Text>}
        <Pressable accessibilityRole="button" accessibilityState={{ busy }} disabled={busy} onPress={onForget}
          style={[styles.forget, { backgroundColor: t.danger, opacity: busy ? 0.6 : 1 }]}>
          <Text style={[TYPE.primaryButton, { color: t.onInk }]}>기억 빼기</Text>
        </Pressable>
        <Pressable accessibilityRole="button" onPress={onKeep} style={styles.keep}>
          <Text style={[TYPE.label, { color: t.ink }]}>그대로 두기</Text>
        </Pressable>
      </SafeAreaView>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.40)' },
  sheet: { width: '100%', maxWidth: 520, alignSelf: 'center', borderTopLeftRadius: 24, borderTopRightRadius: 24,
    paddingHorizontal: SPACE.xl, paddingTop: SPACE.xl, paddingBottom: SPACE.l, gap: SPACE.m },
  quote: { borderRadius: RADIUS.chip, paddingHorizontal: SPACE.m, paddingVertical: SPACE.m },
  forget: { minHeight: 52, borderRadius: RADIUS.chip, alignItems: 'center', justifyContent: 'center', marginTop: SPACE.s },
  keep: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
});
