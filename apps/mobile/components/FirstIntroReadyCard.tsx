import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { useLetterAlerts } from '../lib/use-letter-alerts';
import { useAppStore } from '../state/app-store';
import { COLORS, RADIUS, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';

const coralTint = COLORS.mark + '16';
const coralEdge = COLORS.mark + '30';
const coralInk = '#94452C';

export function FirstIntroReadyCard({ style }: { style: StyleProp<ViewStyle> }) {
  const delivered = useAppStore(s => s.letters.length > 0);
  const paused = useAppStore(s => s.settings.pauseLetters);
  const { permission, busy, failed, enabled, toggle } = useLetterAlerts();
  const [previewPrompt, setPreviewPrompt] = useState(false);

  async function enable() {
    await toggle(true);
    setPreviewPrompt(false);
  }

  return <View style={[styles.card, style]}>
    <View style={styles.heading}>
      <View style={styles.copy}>
        <Text style={[TYPE.heading, { color: COLORS.ink }]}>첫 소개 준비가 끝났어요</Text>
        <Text style={[TYPE.supporting, { color: COLORS.sub }]}>
          {delivered ? '첫 소개 편지가 도착했어요.' : paused
            ? '지금은 소개를 쉬고 있어요. 소개를 다시 켜면 첫 편지를 기다릴게요.'
            : '지금은 더 하실 일이 없어요. 편지가 도착하면 여기서 볼 수 있어요.'}
        </Text>
      </View>
      <View aria-hidden style={styles.paperSlot}>
        <View style={styles.paper}>
          <View style={styles.bookmark}><Ionicons name="bookmark" size={16} color={COLORS.mark} /></View>
          <Ionicons name="checkmark" size={17} color={coralInk} />
          <View style={styles.paperRule} />
        </View>
      </View>
    </View>
    {!delivered && !paused && <View style={styles.footer}>
      {enabled ? <View style={styles.line}>
        <Ionicons name="notifications" size={15} color={COLORS.sub} />
        <Text accessibilityLiveRegion="polite" style={[TYPE.supporting, { color: COLORS.sub }]}>편지가 오면 알려드릴게요</Text>
      </View> : previewPrompt ? <>
        <Text style={[TYPE.supporting, { color: COLORS.ink }]}>새 편지 알림을 허용할까요?</Text>
        <View style={styles.promptActions}>
          <Pressable accessibilityRole="button" onPress={() => setPreviewPrompt(false)} style={styles.option}>
            <Text style={[TYPE.action, { color: COLORS.sub }]}>나중에</Text>
          </Pressable>
          <Pressable accessibilityRole="button" disabled={busy} onPress={enable} style={styles.option}>
            <Text style={[TYPE.action, { color: COLORS.ink }]}>허용</Text>
          </Pressable>
        </View>
      </> : <Pressable accessibilityRole="button" accessibilityLabel={permission === 'settings' ? '기기 알림 설정 열기' : '새 편지 알림 받기'} disabled={busy}
        onPress={Platform.OS === 'web' ? () => setPreviewPrompt(true) : enable}
        style={({ pressed }) => [styles.action, { backgroundColor: pressed ? COLORS.line : COLORS.fill }]}>
        <Ionicons name="notifications-outline" size={16} color={COLORS.ink} />
        <Text style={[TYPE.action, styles.actionLabel, { color: COLORS.ink }]}>{permission === 'settings' ? '기기 알림 설정 열기' : '새 편지 알림 받기'}</Text>
        <Ionicons name="chevron-forward" size={14} color={COLORS.sub} />
      </Pressable>}
      {failed && <Text accessibilityLiveRegion="polite" style={[TYPE.caption, { color: COLORS.sub }]}>알림 설정을 열지 못했어요. 다시 시도해 주세요.</Text>}
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  card: { flexShrink: 1, minWidth: 0, paddingHorizontal: SPACE.m, paddingVertical: SPACE.l, gap: SPACE.l },
  heading: { flexDirection: 'row', gap: SPACE.s, alignItems: 'flex-start' },
  copy: { flexShrink: 1, minWidth: 0, gap: SPACE.xs },
  paperSlot: { alignItems: 'center', paddingTop: SPACE.xs },
  paper: { width: 33, height: 41, borderWidth: 1, borderColor: coralEdge, backgroundColor: coralTint, borderRadius: 5, transform: [{ rotate: '7deg' }], justifyContent: 'flex-end', paddingLeft: 5, paddingBottom: 7, gap: 2 },
  bookmark: { position: 'absolute', top: -3, right: 1 },
  paperRule: { height: 2, width: 16, borderRadius: 1, backgroundColor: COLORS.mark, opacity: 0.45 },
  footer: { gap: SPACE.xs },
  action: { minHeight: 44, borderRadius: RADIUS.chip, flexDirection: 'row', alignItems: 'center', paddingHorizontal: SPACE.m, gap: SPACE.s },
  actionLabel: { flex: 1 },
  line: { flexDirection: 'row', gap: SPACE.s, alignItems: 'center' },
  promptActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: SPACE.s },
  option: { minHeight: 44, minWidth: 52, alignItems: 'center', justifyContent: 'center' },
});
