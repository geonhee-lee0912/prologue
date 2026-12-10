import type { AppState, GalpiMessage } from './types';
import { isLetterClosed } from './letters';

type Timeline = Pick<AppState, 'galpiMessages' | 'letters' | 'connections'>;
type ReadState = Timeline & Pick<AppState, 'galpiLastReadAt' | 'galpiReadIds'>;

/** 닫힌 소개의 원본 카드는 종료 안내로 남고, 소개 내용과 프로필 열기 안내는 감춘다. */
export function visibleGalpiMessages(state: Timeline, now = new Date()): GalpiMessage[] {
  return state.galpiMessages.filter(message => {
    const id = message.kind === 'profileShared' ? message.letterId : message.kind === 'text' ? message.followsLetterId : undefined;
    if (!id) return true;
    const letter = state.letters.find(item => item.id === id);
    return !!letter && !isLetterClosed(letter, now, state.connections.some(c => c.letterId === id && c.ended));
  });
}

export function unreadGalpiMessages(state: ReadState): GalpiMessage[] {
  const read = new Set(state.galpiReadIds);
  return visibleGalpiMessages(state).filter(message => message.from === 'galpi'
    && (state.galpiLastReadAt === null || message.at > state.galpiLastReadAt)
    && !read.has(message.id));
}

/** 대화방을 열 때 먼저 보여 줄 메시지 — 안 읽은 새 편지가 있으면 그 편지, 없으면 안 읽은 첫 메시지 (운영자 화면 검토 2026-12-10) */
export function galpiEntryMessage(state: ReadState): GalpiMessage | undefined {
  const unread = unreadGalpiMessages(state);
  return [...unread].reverse().find(message => message.kind === 'letter') ?? unread[0];
}

export function readVisibleGalpiMessages(state: ReadState, ids: string[]): string[] | undefined {
  const visible = new Set(ids);
  const newlyRead = unreadGalpiMessages(state).filter(message => visible.has(message.id));
  if (newlyRead.length) return [...(state.galpiReadIds ?? []), ...newlyRead.map(message => message.id)];
}

export function isRowInView(row: { y: number; height: number }, top: number, bottom: number) {
  if (row.height <= 0 || bottom <= top) return false;
  const visibleHeight = Math.min(bottom, row.y + row.height) - Math.max(top, row.y);
  return visibleHeight >= Math.min(36, row.height / 2, (bottom - top) / 2);
}
