import { useRouter } from 'expo-router';
import type { PersonRow } from '../domain/chat-list';
import { TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';
import { Photo } from './Photo';
import { ChatListRow } from './ChatListRow';

export function PersonChatRow({ row, divider }: { row: PersonRow; divider?: boolean }) {
  const router = useRouter();
  const t = useTheme();
  return (
    <ChatListRow
      avatar={<Photo uri={row.photoUri} name={row.name} height={50} width={50} rounded={14} />}
      title={<Text numberOfLines={1} style={[TYPE.label, { color: t.ink }]}>{row.name}</Text>}
      preview={row.preview} at={row.lastAt} unread={row.unreadCount} divider={divider}
      profileLabel={`${row.name} 님 소개 프로필 보기`}
      chatLabel={`${row.name} 님과의 대화, ${row.preview}${row.unreadCount ? `, 안 읽은 메시지 ${row.unreadCount}개` : ''}`}
      onProfile={() => router.push(`/friend/${row.id}`)} onChat={() => router.push(`/chat/${row.id}`)}
    />
  );
}
