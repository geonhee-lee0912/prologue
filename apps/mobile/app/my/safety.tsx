import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { SettingsGroup, SettingsPage, SettingsRow } from '../../components/SettingsList';
import { Button, confirm } from '../../components/ds';
import { findSafetySubject } from '../../domain/connection-safety';
import { GALPI_FAILURE_TEXT } from '../../domain/galpi-sync';
import { blockLetterOn, blockServerRoomLetterOn, type LetterSyncResult } from '../../lib/letters-sync';
import { useAppStore } from '../../state/app-store';
import { GUTTER, COLORS, SPACE, TYPE } from '../../theme/tokens';

export default function SafetyScreen() {
  const router = useRouter();
  const { roomId, letterId } = useLocalSearchParams<{roomId?: string; letterId?: string}>();
  const rooms = useAppStore(s => s.connections);
  const letters = useAppStore(s => s.letters);
  const receipts = useAppStore(s => s.reportReceipts);
  const blockRoom = useAppStore(s => s.blockIntroduction);
  const serverRooms = useAppStore(s => s.serverRooms);
  const subject = findSafetySubject({ connections: rooms, letters }, { roomId, letterId }, new Date());
  const room = subject?.room;
  // 서버가 닫은 편지에는 상대 이름이 없다 — 차단한 직후에는 누른 때의 이름으로 "차단한 상대예요"를 보인다
  const [blockedName, setBlockedName] = useState<string>();
  const name = subject?.name ?? blockedName;
  const blocked = subject?.blocked || !!blockedName;
  // 편지 상대는 서버에 차단을 남긴다(서버 계정). 남기지 못하면 차단하지 않고 다시 누를 수 있게 둔다
  const [blocking, setBlocking] = useState(false);
  const [blockFailure, setBlockFailure] = useState<Exclude<LetterSyncResult, 'ok'>>();
  const block = async () => {
    // 되돌리기 어려운 일 — 화면에는 옅은 빨강 버튼, 확인창 안에 빨간 버튼 (디자인 시스템)
    const ok = await confirm({ title: `${name} 님을 차단할까요?`, message: '서로의 프로필과 대화가 닫히고 예정된 약속도 취소돼요.', confirmLabel: '차단하기', danger: true });
    if (!ok) return;
    // 서버 대화방은 대화방 번호가 편지 번호라 편지 차단으로 서버에 남긴다 (사람과의 대화 설계 4장 10번)
    if (room && !serverRooms) { blockRoom({ roomId: room.id }); return; }
    const target = room ? room.letterId : letterId;
    if (!target || blocking) return;
    setBlocking(true);
    setBlockFailure(undefined);
    const result = room ? await blockServerRoomLetterOn(target) : await blockLetterOn(target);
    setBlocking(false);
    if (result === 'ok') setBlockedName(name);
    else setBlockFailure(result);
  };
  const close = () => router.canGoBack() ? router.back() : router.replace('/settings');
  const report = () => {
    if (!subject && !blockedName) return;
    router.push({ pathname: '/report', params: room ? { previewRoom: room.id, from: 'safety' } : { previewLetter: letterId, from: 'safety' } });
  };
  if (roomId || letterId) {
    return <SettingsPage title="안전 관리" back={close}>
      <View style={styles.body}><View style={styles.inset}>
        <Text accessibilityRole="header" style={TYPE.title}>{name ? name + ' 님' : '상대를 찾을 수 없어요'}</Text>
        {!!name && <Text style={styles.hint}>{blocked ? '차단한 상대예요. 다시 소개되거나 메시지를 받을 수 없어요.' :
          '차단하면 서로의 프로필과 대화가 닫히고 예정된 약속도 취소돼요. 상대에게 차단 사실을 따로 알리지 않아요.'}</Text>}
        {!!name && !blocked && <View style={styles.action}><Button label="이 상대 차단하기" kind="dangerWeak"
          loading={blocking} onPress={() => void block()} /></View>}
        {!!name && !blocked && blockFailure && <Text style={styles.hint} accessibilityLiveRegion="polite">
          {blockFailure === 'login' ? GALPI_FAILURE_TEXT.login : '차단을 저장하지 못했어요. 연결을 확인하고 다시 눌러 주세요.'}</Text>}
        </View>
        {!!name && <SettingsRow label="신고하기" icon="flag-outline" onPress={report} />}
        {blocked && <View style={[styles.action, styles.inset]}><Button label="홈으로" onPress={() => router.dismissTo('/friends')} /></View>}
      </View>
    </SettingsPage>;
  }
  const blockedRooms = rooms.filter(r => r.blockedByMe);
  const blockedLetters = letters.filter(l => l.blockedByMe && !blockedRooms.some(r => r.letterId === l.id));
  return <SettingsPage title="차단·신고 관리" back={close}>
    <SettingsGroup title="차단한 상대">
      {blockedRooms.map(r => <SettingsRow key={r.id} label={r.name} detail="차단됨"
        onPress={() => router.push({pathname:'/my/safety', params:{roomId:r.id}})} />)}
      {blockedLetters.map(l => <SettingsRow key={l.id} label={l.profiles[l.chosenCandidateId!]?.name ?? '소개 상대'} detail="차단됨"
        onPress={() => router.push({pathname:'/my/safety', params:{letterId:l.id}})} />)}
      {!blockedRooms.length && !blockedLetters.length && <Text style={styles.empty}>차단한 상대가 없어요.</Text>}
    </SettingsGroup>
    <SettingsGroup title="신고 기록">
      {!receipts.length ? <Text style={styles.empty}>아직 신고 기록이 없어요.</Text> : [...receipts].reverse().map(r => (
        <View key={r.key} style={styles.receipt}><Text style={TYPE.body}>신고 접수 미리보기</Text>
          <Text style={styles.hint}>{new Date(r.at).toLocaleDateString('ko-KR')}</Text></View>))}
    </SettingsGroup>
    <SettingsGroup title="도움받기"><SettingsRow label="고객센터" onPress={() => router.push('/my/help')} /></SettingsGroup>
  </SettingsPage>;
}
const styles = StyleSheet.create({
  body: { paddingVertical: SPACE.xl, gap: SPACE.m },
  inset: { paddingHorizontal: GUTTER.screen, gap: SPACE.m },
  hint: { ...TYPE.supporting, color: COLORS.sub },
  empty: { ...TYPE.body, color: COLORS.sub, paddingHorizontal: GUTTER.screen, paddingVertical: SPACE.l },
  action: { flexDirection: 'row', marginTop: SPACE.m },
  receipt: { gap: SPACE.xs, paddingHorizontal: GUTTER.screen, paddingVertical: SPACE.l },
});
