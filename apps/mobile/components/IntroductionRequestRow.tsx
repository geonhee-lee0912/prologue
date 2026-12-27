import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { AppState, Pressable, StyleSheet, View } from 'react-native';
import { remainingIntroductions } from '../domain/introduction-criteria';
import { pinnedLetter } from '../domain/letters';
import { ignoreCapCut } from '../domain/ticket-wallet';
import { CONDUCT_COPY } from '@prologue/shared';
import { introductionsPausedForNoShow } from '../domain/no-show';
import { slowedUntil } from '../domain/standing';
import { gathering } from '../domain/launch';
import { endOfLocalDay, untilLabel } from '../domain/time';
import { galpiUsesServer } from '../lib/galpi-server';
import { useAppStore } from '../state/app-store';
import { useNoShowView } from '../state/use-standing';
import { SPACE, TYPE, RADIUS } from '../theme/tokens';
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
  const beforeLaunch = useAppStore(s => gathering(s));
  const [time, setTime] = useState(Date.now);
  // 로그인한 계정에는 소개 엔진이 아직 없다 — 예시 소개를 부르는 줄을 그리지 않는다 (소개 준비 연결 설계)
  const [server, setServer] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    void galpiUsesServer().then(uses => { if (live) setServer(uses); });
    return () => { live = false; };
  }, []);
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
  if (server !== false || beforeLaunch || !ready || pending || request?.kind === 'first' || noShowPaused) return null;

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
      {/* 남은 개수는 보이지 않는다 — 배급처럼 읽힌다 (하드룰 3, 운영자 화면 검토 2026-12-10) */}
      {!paused && request && <Text style={[TYPE.caption, { color: t.sub }]}>좋은 분이 보이면 알려 드릴게요</Text>}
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
  const status = useNoShowView();
  if (status.kind === 'none') return null;
  const label = status.kind === 'notice' ? '만남에 관한 안내가 있어요'
    : status.kind === 'reviewing' ? '보내 주신 사정을 읽고 있어요'
    : status.kind === 'accepted' ? '보내 주신 사정을 확인했어요' : '새 소개를 잠시 멈췄어요';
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

/** 서버 계정 — 새 편지가 준 동안 끝나는 날만 보인다. 까닭은 갈피가 대화에서 한 번 말한다 (무시·노쇼·기다림 설계 4장) */
export function SlowedLettersRow() {
  const t = useTheme();
  const serverLetters = useAppStore(s => s.serverLetters);
  const serverStanding = useAppStore(s => s.serverStanding);
  const until = slowedUntil({ serverLetters, serverStanding }, new Date());
  if (!until) return null;
  return <View style={[styles.row, { backgroundColor: t.fill }]}>
    <Ionicons name="mail-outline" size={17} color={t.sub} />
    <Text style={[TYPE.action, styles.info, { color: t.ink }]}>{CONDUCT_COPY.slowedRow} · {untilLabel(until)}</Text>
  </View>;
}

/** 출시 전 진행률 — 운영자가 넣은 숫자를 그대로 보인다 (컨셉 v2 8장) */
export function LaunchProgressRow() {
  const t = useTheme();
  const launch = useAppStore(s => s.launch);
  const setProgress = useAppStore(s => s.setMockLaunchProgress);
  if (launch.openedAt !== null) return null;
  const progress = Math.floor(launch.progress);
  return <View accessible accessibilityLabel={`소개가 열리기까지 ${progress}퍼센트`} style={[styles.row, styles.launch, { backgroundColor: t.fill }]}>
    <View style={styles.launchHead}>
      <Ionicons name="people-outline" size={17} color={t.sub} />
      <Text style={[TYPE.action, styles.info, { color: t.ink }]}>소개가 열리기까지 {progress}%</Text>
      {__DEV__ && <Pressable accessibilityRole="button" onPress={() => setProgress(progress >= 88 ? 100 : progress + 12)} style={styles.control}>
        <Text style={[TYPE.caption, { color: t.sub }]}>모의 +12%</Text>
      </Pressable>}
    </View>
    <View style={[styles.track, { backgroundColor: t.line }]}><View style={[styles.bar, { width: `${progress}%`, backgroundColor: t.mark }]} /></View>
    <Text style={[TYPE.caption, { color: t.sub }]}>사람이 충분히 모이면 아무에게도 보이지 않게 소개가 시작돼요. 그때까지 갈피와의 대화는 모두 무료예요.</Text>
  </View>;
}

const styles = StyleSheet.create({
  launch: { flexDirection: 'column', alignItems: 'stretch', gap: SPACE.xs, paddingVertical: SPACE.s },
  launchHead: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  track: { height: 4, borderRadius: 2, overflow: 'hidden' },
  bar: { height: 4, borderRadius: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, paddingHorizontal: SPACE.m, minHeight: 48, paddingVertical: SPACE.xs, borderRadius: RADIUS.m },
  info: { flex: 1, minWidth: 0 },
  action: { flexDirection: 'row', gap: 3, alignItems: 'center', minHeight: 24 },
  control: { justifyContent: 'center', paddingHorizontal: SPACE.xs, minHeight: 44 },
});
