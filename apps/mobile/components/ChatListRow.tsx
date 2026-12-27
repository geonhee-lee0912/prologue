import type { ReactNode } from 'react';
import { Feather } from '@expo/vector-icons';
import type { GalpiRow } from '../domain/chat-list';
import { Pressable, StyleSheet, View } from 'react-native';
import { calendarDayDiff } from '../domain/time';
import { COLORS, GUTTER, SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';
import { CountBadge } from './CountBadge';

const clock = new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit', hour12: true });

function timeLabel(at: string) {
  const date = new Date(at);
  const days = calendarDayDiff(new Date(), date);
  return days === 0 ? clock.format(date) : days === 1 ? '어제' : `${date.getMonth() + 1}월 ${date.getDate()}일`;
}

type Props = {
  avatar: ReactNode;
  title: ReactNode;
  preview: string;
  event?: GalpiRow['event'];
  at?: string | null;
  unread: number;
  divider?: boolean;
  profileLabel: string;
  chatLabel: string;
  onProfile: () => void;
  onChat: () => void;
};

export function ChatListRow({ avatar, title, preview, event, at, unread, divider, profileLabel, chatLabel, onProfile, onChat }: Props) {
  const t = useTheme();
  return <View style={styles.row}>
    <Pressable style={styles.photo} accessibilityRole="button" accessibilityLabel={profileLabel} onPress={onProfile}>{avatar}</Pressable>
    <Pressable style={({ pressed }) => [styles.chat, divider && { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: t.line },
      pressed && { backgroundColor: t.fill }]} accessibilityRole="button" accessibilityLabel={chatLabel} onPress={onChat}>
      <View style={styles.line}>
        <View style={styles.textSpace}>{title}</View>
        {at ? <Text numberOfLines={1} style={styles.time}>{timeLabel(at)}</Text> : null}
      </View>
      <View style={styles.line}>
        <View style={[styles.textSpace, styles.preview]}>
          {event && <Feather name={event === 'letter' ? 'mail' : 'check-square'} size={14} color={t.mark} />}
          <Text numberOfLines={1} style={[TYPE.supporting, { flexShrink: 1, color: unread > 0 ? t.ink : t.sub }]}>{preview}</Text>
        </View>
        <CountBadge count={unread} />
      </View>
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  row: { minHeight: 80, paddingHorizontal: GUTTER.screen, flexDirection: 'row' },
  photo: { justifyContent: 'center', paddingRight: SPACE.m },
  chat: { flex: 1, minWidth: 0, justifyContent: 'center', gap: SPACE.xs, paddingVertical: SPACE.m },
  time: { ...TYPE.caption, color: COLORS.sub, flexShrink: 0, fontVariant: ['tabular-nums'] },
  line: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  textSpace: { flex: 1, minWidth: 0 },
  preview: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs },
});
