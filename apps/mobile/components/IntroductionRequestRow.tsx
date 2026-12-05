import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { remainingIntroductions } from '../domain/introduction-criteria';
import { pinnedLetter } from '../domain/letters';
import { ignoreCapCut } from '../domain/ticket-wallet';
import { introductionsPausedForNoShow, noShowStatus } from '../domain/no-show';
import { endOfLocalDay, untilLabel } from '../domain/time';
import { useAppStore } from '../state/app-store';
import { SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';

export function IntroductionRequestRow() {
  const t = useTheme();
  const router = useRouter();
  const letters = useAppStore(s => s.letters);
  const rooms = useAppStore(s => s.connections);
  const ready = useAppStore(s => s.interview.completed && !s.galpiMessages.some(m => m.kind === 'meetingAreaCheck' && !m.confirmed));
  const member = useAppStore(s => s.galpiChatAccess === 'member');
  const paused = useAppStore(s => s.settings.pauseLetters);
  const request = useAppStore(s => s.introductionRequest);
  const start = useAppStore(s => s.requestNextIntroduction);
  const cancel = useAppStore(s => s.cancelIntroductionRequest);
  const noShowPaused = useAppStore(s => introductionsPausedForNoShow(s, new Date()));
  const [time, setTime] = useState(Date.now);
  const now = new Date(time);
  const pending = pinnedLetter(letters, now);
  const refreshAt = Math.min(endOfLocalDay(now).getTime(), pending ? Date.parse(pending.expiresAt) : Infinity);
  useEffect(() => {
    const refresh = () => setTime(Date.now());
    refresh();
    const timer = setTimeout(refresh, Math.max(1, refreshAt - Date.now() + 1));
    const sub = AppState.addEventListener('change', status => { if (status === 'active') refresh(); });
    return () => { clearTimeout(timer); sub.remove(); };
  }, [refreshAt]);
  if (!ready || pending || request?.kind === 'first' || noShowPaused) return null;

  const count = remainingIntroductions(letters, now, member, rooms);
  const capCut = ignoreCapCut(rooms, now);
  const label = paused ? '소개 쉬는 중' : request ? '다음 소개 기다리는 중' : count ? '다음 소개 받기' : '오늘 받을 수 있는 소개를 모두 받았어요';
  const action = paused ? () => router.push('/me/introduction-settings') : request ? cancel : count ? start : undefined;
  const control = paused ? '소개 설정' : request ? '요청 취소' : undefined;
  const row = [styles.row, { backgroundColor: t.fill }];
  const contents = <>
    <Ionicons name={paused ? 'pause-circle-outline' : request ? 'time-outline' : 'mail-outline'} size={17} color={t.sub} />
    <View style={styles.info}>
      {action && !control ? <View style={styles.action}>
        <Text style={[TYPE.action, { color: t.ink }]}>{label}</Text>
        <Ionicons name="chevron-forward" size={14} color={t.sub} />
      </View> : <Text accessibilityLiveRegion="polite" style={[TYPE.action, { color: t.ink }]}>{label}</Text>}
      {!paused && count > 0 && <Text style={[TYPE.caption, { color: t.sub }]}>오늘 최대 {count}명 더</Text>}
      {!paused && capCut && <Text style={[TYPE.caption, { color: t.sub }]}>첫 메시지에 답하지 못한 연결이 90일 안에 두 번 있어서 {untilLabel(new Date(capCut.until))} 주 편지가 한 통 줄었어요.</Text>}
    </View>
    {control && <Pressable accessibilityRole="button" onPress={action} style={styles.control}>
      <Text style={[TYPE.action, { color: t.ink }]}>{control}</Text>
    </Pressable>}
  </>;
  return action && !control ? <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={action} style={row}>{contents}</Pressable>
    : <View style={row}>{contents}</View>;
}

/** 노쇼 알림·소명·멈춤을 알리는 줄. 누가·언제·몇 번인지는 보이지 않는다 (컨셉 v2 4.4) */
export function NoShowNoticeRow() {
  const t = useTheme();
  const router = useRouter();
  const reports = useAppStore(s => s.noShowReports);
  const appeal = useAppStore(s => s.noShowAppeal);
  const status = noShowStatus({ noShowReports: reports, noShowAppeal: appeal }, new Date());
  if (status.kind === 'none') return null;
  const label = status.kind === 'notice' ? '만남에 관한 안내가 있어요'
    : status.kind === 'reviewing' ? '보내 주신 사정을 읽고 있어요' : '새 소개를 잠시 멈췄어요';
  return <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => router.push('/me/no-show-notice')}
    style={[styles.row, { backgroundColor: t.fill }]}>
    <Ionicons name="information-circle-outline" size={17} color={t.sub} />
    <View style={styles.info}>
      <View style={styles.action}>
        <Text style={[TYPE.action, { color: t.ink }]}>{label}</Text>
        <Ionicons name="chevron-forward" size={14} color={t.sub} />
      </View>
      {status.kind === 'paused' && <Text style={[TYPE.caption, { color: t.sub }]}>{untilLabel(new Date(status.until))}</Text>}
    </View>
  </Pressable>;
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, paddingHorizontal: SPACE.m, minHeight: 48, paddingVertical: SPACE.xs, borderRadius: 14 },
  info: { flex: 1, minWidth: 0 },
  action: { flexDirection: 'row', gap: 3, alignItems: 'center', minHeight: 24 },
  control: { justifyContent: 'center', paddingHorizontal: SPACE.xs, minHeight: 44 },
});
