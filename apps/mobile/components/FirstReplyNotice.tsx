import { useCallback, useReducer } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from 'expo-router';
import { connectionTicketOutcome, ticketNames } from '../domain/ticket-wallet';
import { untilLabel } from '../domain/time';
import type { Connection, Letter } from '../domain/types';
import { useAppStore } from '../state/app-store';
import { useTheme } from '../theme/use-theme';
import { SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';

export function FirstReplyNotice({ room, letter }: { room: Connection; letter: Letter | undefined }) {
  const t = useTheme();
  const [, tick] = useReducer((n: number) => n + 1, 0);
  const ticket = useAppStore(s => s.tickets.find(item => item.id === letter?.reservedTicketId));
  // 서버 대화방은 연결권을 정산하지 않는다 — 기한 문장만 (사람과의 대화 설계 4장 5번)
  const serverRooms = useAppStore(s => s.serverRooms);

  const result = connectionTicketOutcome(room, new Date());
  useFocusEffect(useCallback(() => {
    tick();
    if (!result.deadline) return;
    const timer = setTimeout(tick, Math.max(0, result.deadline - Date.now()) + 1);
    const sub = AppState.addEventListener('change', s => { if (s === 'active') tick(); });
    return () => { clearTimeout(timer); sub.remove(); };
  }, [result.deadline]));
  const hasReservedTicket = !serverRooms && !!letter?.reservedTicketId;
  const ticketName = ticket ? ticketNames[ticket.kind] : '연결권';
  let label: string;
  if (result.deadline && (result.stage === 'firstGreeting' || (result.stage === 'firstReply' && result.firstFrom === 'them'))) {
    label = (result.stage === 'firstGreeting' ? '첫인사' : '첫 답장') + ' · ' + untilLabel(new Date(result.deadline));
  } else if (result.stage === 'noReply' || result.stage === 'noGreeting' || result.stage === 'endedEarly') {
    const closing = result.stage === 'endedEarly' ? '연결이 종료됐어요.' :
      result.stage === 'noReply' ? '첫 답장 기한이 지났어요.' : '첫인사 기한이 지났어요.';
    if (result.stage === 'endedEarly' && !hasReservedTicket) return null;
    label = closing;
    if (hasReservedTicket) {
      label += ' ' + ticketName + (result.status === 'restored' ? ' 한 장을 돌려받았어요.' : ' 한 장을 사용했어요.');
    } else if (!serverRooms && (result.stage === 'noGreeting' || (result.stage === 'noReply' && result.firstFrom === 'them'))) {
      // 멤버십으로 이어진 연결을 무시하면 다음 연결 한 번은 연결권이 필요하다 (컨셉 v2 4.3)
      label += ' 다음 연결 한 번은 연결권이 필요해요.';
    }
  } else if (result.stage === 'review' && hasReservedTicket) {
    label = '이 연결에 예약한 연결권은 처리 결과를 확인하고 있어요.';
  } else { return null; }
  return <View style={[styles.notice, { backgroundColor: t.bg }]}>
    <Ionicons name="time-outline" size={16} color={t.sub} />
    <Text style={[TYPE.notice, styles.text, { color: t.sub }]}>{label}</Text>
  </View>;
}
const styles = StyleSheet.create({
  notice: { marginTop: SPACE.s, alignSelf: 'center', flexDirection: 'row', gap: SPACE.s, alignItems: 'center',
    borderRadius: 12, paddingVertical: SPACE.s, paddingHorizontal: SPACE.m },
  text: { flexShrink: 1 },
});
