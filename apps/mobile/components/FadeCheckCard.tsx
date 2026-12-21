import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { daysSinceMyLastTurn, fadeCheckDue } from '../domain/conversation-end';
import { roomActionFailureText } from '../domain/room-action';
import { reportFadedRoomOn } from '../lib/rooms-sync';
import type { Connection } from '../domain/types';
import { useAppStore } from '../state/app-store';
import { useTheme } from '../theme/use-theme';
import { RADIUS, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';
import { Button } from './ui';

/**
 * 대화 성립 뒤 내 말에 답이 없을 때 남겨진 나에게만 보이는 카드 (컨셉 v2 4.2 ④).
 * 상대에게는 아무것도 보이지 않는다 — 읽음·답장 압박 금지 (하드룰 6). 안전 신고와는 따로 둔다
 */
export function FadeCheckCard({ room }: { room: Connection }) {
  const t = useTheme();
  const wait = useAppStore(s => s.keepWaitingForReply);
  const [sending, setSending] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const now = new Date();
  if (!fadeCheckDue(room, now)) return null;
  const days = daysSinceMyLastTurn(room, now);
  return <View style={[styles.card, { backgroundColor: t.bg, borderColor: t.line }]}>
    <Text accessibilityRole="header" style={[TYPE.action, { color: t.ink }]}>대화가 끝난 것 같나요?</Text>
    <Text style={[TYPE.supporting, { color: t.sub }]}>
      {room.name} 님의 답이 {days}일째 없어요. 끝난 것 같으면 알려 주세요. 이 대화를 정리하고 다음 소개로 넘어가요. 알려 준 내용은 {room.name} 님에게 보이지 않아요.
    </Text>
    <View style={styles.row}>
      <Button variant="secondary" label="더 기다릴게요" onPress={() => wait(room.id)} />
      <Button label="끝난 것 같아요" disabled={sending} onPress={async () => {
        setSending(true);
        setFailure(null);
        const result = await reportFadedRoomOn(room.id);
        setSending(false);
        if (result !== 'ok') setFailure(roomActionFailureText('faded', result));
      }} />
    </View>
    {failure && <Text style={[TYPE.supporting, { color: t.sub }]} accessibilityLiveRegion="polite">{failure}</Text>}
  </View>;
}

const styles = StyleSheet.create({
  card: { marginTop: SPACE.m, marginHorizontal: SPACE.s, padding: SPACE.l, gap: SPACE.s, borderRadius: RADIUS.card, borderWidth: StyleSheet.hairlineWidth },
  row: { flexDirection: 'row', gap: SPACE.s, marginTop: SPACE.xs },
});
