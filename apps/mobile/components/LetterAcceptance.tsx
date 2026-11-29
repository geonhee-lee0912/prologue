import { Ionicons } from '@expo/vector-icons';
import type { ConnectionTicket } from '@prologue/shared';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { untilLabel } from '../domain/time';
import { RADIUS, SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';
import { profileSheetEdges } from './profile-sheet-insets';
import { Button } from './ui';

const ticketNames = { free: '무료 연결권', regular: '일반 연결권', special: '특별 연결권' } as const;

export function TicketPicker({ name, tickets, onClose, onAccept, onShop }: {
  name: string; tickets: ConnectionTicket[]; onClose: () => void; onAccept: (ticketId: string) => void; onShop: () => void;
}) {
  const t = useTheme();
  const [selected, setSelected] = useState<string>();
  const ticket = tickets.find(item => item.id === selected);
  return <Modal visible transparent animationType="slide" onRequestClose={onClose}>
    <View style={styles.overlay}>
      <Pressable accessible={false} style={StyleSheet.absoluteFill} onPress={onClose} />
      <SafeAreaView accessibilityViewIsModal edges={profileSheetEdges} style={[styles.sheet, { backgroundColor: t.bg }]}>
        <View style={styles.heading}>
          <Text accessibilityRole="header" style={[TYPE.heading, styles.flex, { color: t.ink }]}>연결권 선택</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="연결권 선택 닫기" onPress={onClose} style={styles.close}>
            <Ionicons name="close" size={22} color={t.ink} />
          </Pressable>
        </View>
        <ScrollView style={styles.scroll} contentContainerStyle={styles.choices}>
          <Text style={[TYPE.body, { color: t.sub }]}>{tickets.length
            ? name + ' 님과 대화할 때 쓸 한 장을 골라주세요.'
            : '지금 사용할 수 있는 연결권이 없어요.'}</Text>
          {tickets.map(item => {
            const checked = item.id === selected;
            const scope = item.kind === 'special' ? '두 사람 몫을 한 장으로' : '내 몫 한 장';
            const expiry = untilLabel(new Date(item.expiresAt));
            return <Pressable key={item.id} accessibilityRole="radio" accessibilityState={{ checked }}
              accessibilityLabel={[ticketNames[item.kind], scope, expiry].join(', ')}
              onPress={() => setSelected(item.id)} style={[styles.choice, { borderColor: checked ? t.mark : t.line }]}>
              <View style={styles.flex}>
                <Text style={[TYPE.label, { color: t.ink }]}>{ticketNames[item.kind]}</Text>
                <Text style={[TYPE.supporting, { color: t.sub }]}>{scope}</Text>
                <Text style={[TYPE.caption, styles.expiry, { color: t.sub }]}>{expiry}</Text>
              </View>
              <Ionicons accessible={false} name={checked ? 'radio-button-on' : 'radio-button-off'} size={21} color={checked ? t.mark : t.sub} />
            </Pressable>;
          })}
        </ScrollView>
        <View style={[styles.footer, { borderColor: t.line }]}>
          {!!tickets.length && <Text style={[TYPE.supporting, { color: t.sub }]}>수락하면 선택한 한 장을 예약해요. 상대가 거절하거나 응답 기한이 지나면 예약이 풀려요.</Text>}
          <View style={styles.row}>{tickets.length
            ? <Button label="대화 수락하기" disabled={!ticket} onPress={() => { if (ticket) onAccept(ticket.id); }} />
            : <Button label="연결권 보러 가기" onPress={onShop} />}</View>
        </View>
      </SafeAreaView>
    </View>
  </Modal>;
}

export function AcceptanceWaiting({ name, ticket, onChat }: {
  name: string; ticket?: ConnectionTicket; onChat: () => void;
}) {
  const t = useTheme();
  return <View style={[styles.waiting, { backgroundColor: t.fill }]}>
    <Ionicons accessible={false} name="chatbubbles-outline" color={t.mark} size={25} />
    <Text accessibilityRole="header" style={[TYPE.heading, { color: t.ink }]}>{name} 님의 답을 기다리고 있어요</Text>
    <Text style={[TYPE.body, { color: t.sub }]}>상대도 수락하면 두 분의 대화방이 열려요. 갈피가 알려드릴게요.</Text>
    {ticket && <View style={[styles.receipt, { borderColor: t.line }]}>
      <Ionicons accessible={false} name="ticket-outline" size={18} color={t.sub} />
      <Text style={[TYPE.action, { color: t.ink }]}>{ticketNames[ticket.kind]} 1장 예약 중</Text>
    </View>}
    <View style={styles.row}><Button label="갈피 대화방으로 돌아가기" variant="secondary" onPress={onChat} /></View>
  </View>;
}

const styles = StyleSheet.create({
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.40)' },
  sheet: { width: '100%', maxWidth: 520, maxHeight: '90%', alignSelf: 'center', borderTopLeftRadius: 24, borderTopRightRadius: 24, overflow: 'hidden' },
  heading: { flexDirection: 'row', alignItems: 'center', paddingLeft: SPACE.xl, paddingRight: SPACE.m, minHeight: 56 },
  close: { width: 44, height: 44, justifyContent: 'center', alignItems: 'center' },
  flex: { flex: 1 }, row: { flexDirection: 'row' }, scroll: { flexGrow: 0, flexShrink: 1 },
  choices: { paddingHorizontal: SPACE.xl, paddingBottom: SPACE.l, gap: SPACE.m },
  choice: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, borderRadius: RADIUS.chip, borderWidth: 1, paddingVertical: SPACE.m, paddingHorizontal: SPACE.l },
  expiry: { marginTop: SPACE.xs }, footer: { borderTopWidth: StyleSheet.hairlineWidth, padding: SPACE.l, gap: SPACE.m },
  waiting: { padding: SPACE.l, gap: SPACE.s, borderRadius: RADIUS.card },
  receipt: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, marginTop: SPACE.xs,
    borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: SPACE.m },
});
