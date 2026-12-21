/**
 * 서버 대화방 → 앱 대화 (사람과의 대화 설계 6·9장). 대화방 번호는 편지 번호다 — 상대의 내부 ID 는 오지 않는다.
 * 안 읽은 위치·축하 카드·"더 기다릴게요"는 이 기기의 것이라 서버 대화방으로 바꿔도 남긴다 (하드룰 6)
 */
import type { PersonMessageDto, RoomDto } from '@prologue/shared';
import type { AppState, Connection, PersonMessage } from './types';

type Rooms = Pick<AppState, 'connections'>;

export function connectionFromServer(room: RoomDto, before: Connection | undefined): Connection {
  return {
    id: room.id,
    letterId: room.id,
    name: room.name,
    photoUri: room.photoUrl,
    connectedAt: room.connectedAt,
    ended: room.ended !== null,
    ...(room.ended ? { endedAt: room.ended.at, endKind: room.ended.kind } : {}),
    ...(before?.fadeCheckDismissedFor ? { fadeCheckDismissedFor: before.fadeCheckDismissedFor } : {}),
    ...(before?.fetchedUpTo ? { fetchedUpTo: before.fetchedUpTo } : {}),
    celebrated: before?.celebrated ?? false,
    // 목록이 준 마지막 메시지도 넣는다 — 대화방을 열기 전에도 목록에 최근 말·안 읽은 표시가 보인다 (설계 6장)
    messages: room.lastMessage ? mergeMessages(before?.messages ?? [], [room.lastMessage]) : before?.messages ?? [],
    lastReadAt: before?.lastReadAt ?? null,
  };
}

/** 서버가 준 대화방으로 바꾼다. 서버에 없는 대화방(나갔거나 끊긴 것)은 남기지 않는다 */
export function mergeServerRooms(state: Rooms, rooms: RoomDto[]): Rooms {
  return { connections: rooms.map(room => connectionFromServer(room, state.connections.find(c => c.id === room.id))) };
}

/** 대화방 하나만 바꾸거나 더한다 — 끝낸 뒤 서버가 돌려준 대화방 */
export function mergeServerRoom(state: Rooms, room: RoomDto): Rooms {
  const before = state.connections.find(c => c.id === room.id);
  const next = connectionFromServer(room, before);
  return { connections: before ? state.connections.map(c => (c.id === room.id ? next : c)) : [next, ...state.connections] };
}

const fromServer = (dto: PersonMessageDto): PersonMessage =>
  ({ id: dto.id, from: dto.from, text: dto.text, at: dto.at, ...(dto.clientId ? { clientId: dto.clientId } : {}) });

const isLocal = (m: PersonMessage) => m.sending || m.failed;

function updateRoom(state: Rooms, roomId: string, change: (messages: PersonMessage[]) => PersonMessage[]): Rooms {
  if (!state.connections.some(c => c.id === roomId)) return state;
  return { connections: state.connections.map(c => (c.id === roomId ? { ...c, messages: change(c.messages) } : c)) };
}

/**
 * 받은 메시지를 번호로 겹치지 않게 시각 순서로 넣는다. 같은 보낼 번호의 보내는 중·실패 말풍선은 서버 메시지로 바뀐다.
 * fetched — 몇 초마다 받기로 받은 것이면 받은 자리를 옮긴다. 보내기 응답은 옮기지 않는다: 내 말이 먼저 붙어도
 * 그보다 앞서 서버에 남은 상대 말을 다음 받기에서 놓치지 않게 (최종 리뷰 #1)
 */
export function appendServerMessages(state: Rooms, roomId: string, dtos: PersonMessageDto[], fetched = false): Rooms {
  if (!state.connections.some(c => c.id === roomId)) return state;
  const last = dtos.at(-1)?.id;
  return { connections: state.connections.map(c => (c.id !== roomId ? c : {
    ...c, messages: mergeMessages(c.messages, dtos), ...(fetched && last ? { fetchedUpTo: last } : {}),
  })) };
}

function mergeMessages(messages: PersonMessage[], dtos: PersonMessageDto[]): PersonMessage[] {
  const delivered = new Set(dtos.map(d => d.clientId).filter(Boolean));
  const confirmed = messages.filter(m => !isLocal(m));
  const known = new Set(confirmed.map(m => m.id));
  const added = dtos.filter(d => !known.has(d.id)).map(fromServer);
  const local = messages.filter(m => isLocal(m) && !delivered.has(m.clientId));
  const ordered = [...confirmed, ...added].sort((a, b) => Date.parse(a.at) - Date.parse(b.at));
  return [...ordered, ...local];
}

/** 보내는 중 말풍선 — 실패한 것을 다시 보내면 같은 자리에서 보내는 중이 된다 */
export function addPendingMessage(state: Rooms, roomId: string, clientId: string, text: string, at: string): Rooms {
  return updateRoom(state, roomId, messages => {
    const pending: PersonMessage = { id: clientId, clientId, from: 'me', text, at, sending: true };
    return messages.some(m => m.clientId === clientId && isLocal(m))
      ? messages.map(m => (m.clientId === clientId && isLocal(m) ? pending : m))
      : [...messages, pending];
  });
}

export function failPendingMessage(state: Rooms, roomId: string, clientId: string): Rooms {
  return updateRoom(state, roomId, messages => messages.map(m => {
    if (m.clientId !== clientId || !m.sending) return m;
    const { sending: _sending, ...rest } = m;
    return { ...rest, failed: true as const };
  }));
}

/** 서버는 상대 사진을 API 경로(letter-photos/<표>)로 준다 — 앱의 API 주소를 붙인다 */
export function withRoomPhotoBase(room: RoomDto, base: string): RoomDto {
  if (!room.photoUrl || /^[a-z]+:/i.test(room.photoUrl)) return room;
  return { ...room, photoUrl: `${base.replace(/\/$/, '')}/${room.photoUrl}` };
}

/** 나가기 — 끝난 대화를 이 기기의 목록에서 지운다(서버 계정은 서버에 남긴 뒤) */
export function withoutConnection(state: Rooms, roomId: string): Rooms {
  return { connections: state.connections.filter(c => c.id !== roomId) };
}
