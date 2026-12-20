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

/**
 * 차례로 읽은 마지막 위치 — 보이는 갈피의 말을 시간순으로 훑어, 처음 안 읽은 말 바로 앞까지 읽은 마지막 말의 시각.
 * 기기에 이 시각 하나만 남겨 앱을 다시 켜도 읽던 위치가 이어진다(사이에 안 읽은 말이 있으면 거기서 멈춘다)
 */
export function galpiReadThrough(state: ReadState): string | null {
  const unread = new Set(unreadGalpiMessages(state).map(message => message.id));
  let through = state.galpiLastReadAt;
  for (const message of visibleGalpiMessages(state)) {
    if (message.from !== 'galpi') continue;
    if (unread.has(message.id)) break;
    if (through === null || message.at > through) through = message.at;
  }
  return through;
}

/** 기기에 남긴 읽은 위치를 되살린다 — 지금 위치보다 나중일 때만 */
export function withRestoredGalpiRead<T extends Pick<AppState, 'galpiLastReadAt'>>(state: T, at: string | null): T {
  if (at === null || (state.galpiLastReadAt !== null && state.galpiLastReadAt >= at)) return state;
  return { ...state, galpiLastReadAt: at };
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
