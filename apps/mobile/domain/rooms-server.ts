/**
 * 서버 대화방 → 앱 대화 (사람과의 대화 설계 6·9장). 대화방 번호는 편지 번호다 — 상대의 내부 ID 는 오지 않는다.
 * 안 읽은 위치·축하 카드·"더 기다릴게요"는 이 기기의 것이라 서버 대화방으로 바꿔도 남긴다 (하드룰 6)
 */
import { MEETING_PLACES, type AppointmentDto, type OwnVenueVisit, type PersonMessageDto, type RoomDto } from '@prologue/shared';
import { canAnswerMeeting } from './actions';
import { GALPI_FAILURE_TEXT, type GalpiFailure } from './galpi-sync';
import type { AppState, Connection, Meeting, PersonMessage } from './types';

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

/** 약속 안내("확정됐어요" 등)는 누구의 말도 아닌 줄로, 약속 카드는 약속 번호와 함께 (약속과 만남 설계 7장) */
const fromServer = (dto: PersonMessageDto): PersonMessage => ({
  id: dto.id, from: dto.kind === 'notice' ? 'system' : dto.from, text: dto.text, at: dto.at,
  ...(dto.clientId ? { clientId: dto.clientId } : {}),
  ...(dto.kind === 'proposal' && dto.appointmentId ? { appointmentId: dto.appointmentId } : {}),
});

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

type RoomsWithMeetings = Pick<AppState, 'connections' | 'meetings'>;

/**
 * 서버가 준 약속 목록을 그 대화방에 씌운다 — 카드마다 지금 상태(답 기다림이면 상태 없음)와 답 대상(메시지 번호로),
 * 그리고 확정 약속은 만남으로. 참석 답은 내 것만 온다. 이 기기에 남긴 후기 표시는 약속 번호로 이어 둔다
 */
export function withServerAppointments(state: RoomsWithMeetings, roomId: string, appointments: AppointmentDto[]): RoomsWithMeetings {
  const room = state.connections.find(c => c.id === roomId);
  if (!room) return state;
  const byId = new Map(appointments.map(a => [a.id, a]));
  const cardOf = new Map(room.messages.filter(m => m.appointmentId).map(m => [m.appointmentId!, m.id]));
  const messages = room.messages.map(m => {
    const appt = m.appointmentId ? byId.get(m.appointmentId) : undefined;
    if (!appt) return m;
    const replyTo = appt.replyTo ? cardOf.get(appt.replyTo) : undefined;
    const revisionOf = appt.revisionOf ? cardOf.get(appt.revisionOf) : undefined;
    return {
      ...m,
      meetingProposal: {
        when: appt.when, place: appt.place,
        ...(appt.address ? { address: appt.address } : {}),
        ...(appt.venueId ? { venueId: appt.venueId } : {}),
        ...(appt.status === 'pending' ? {} : { status: appt.status }),
        ...(replyTo ? { replyTo } : {}),
        ...(revisionOf ? { revisionOf } : {}),
      },
    };
  });
  // 후기 자리 목록에서 먼저 온 같은 약속의 만남(대화방 없음)도 이 대화방의 만남 하나로 합친다
  const confirmed = new Set(appointments.filter(a => a.status === 'confirmed').map(a => a.id));
  const ours = (m: Meeting) => m.connectionId === roomId || (!!m.reviewAppointmentId && confirmed.has(m.reviewAppointmentId));
  const kept = state.meetings.filter(m => !ours(m));
  const before = new Map(state.meetings.filter(m => ours(m) && m.reviewAppointmentId).map(m => [m.reviewAppointmentId!, m]));
  const meetings: Meeting[] = appointments.filter(a => a.status === 'confirmed').map(a => {
    const prior = before.get(a.id);
    const proposalId = cardOf.get(a.id);
    return {
      ...prior,
      ...(proposalId ? { proposalId } : {}),
      reviewAppointmentId: a.id,
      connectionId: roomId,
      date: a.when,
      place: a.place,
      ...(a.address ? { address: a.address } : {}),
      ...(a.venueId ? { venueId: a.venueId } : {}),
      feedbackGiven: prior?.feedbackGiven ?? false,
      ...(a.myAttendance ? { attendance: a.myAttendance } : {}),
    };
  });
  return {
    connections: state.connections.map(c => (c.id === roomId ? { ...c, messages } : c)),
    meetings: [...kept, ...meetings],
  };
}

/**
 * 약속 카드에 답(수락·거절)이 실패했을 때 카드 아래 한 줄 (약속과 만남 설계 9장).
 * 실패하면 대화방을 다시 받으니, 다시 받은 카드가 더는 답할 수 없으면 그 사이 약속이 바뀐 것이다
 */
export function meetingAnswerFailure(result: 'ok' | GalpiFailure, card: PersonMessage | undefined, now: Date): string | null {
  if (result === 'ok') return null;
  if (result === 'login') return GALPI_FAILURE_TEXT.login;
  return canAnswerMeeting(card, now) ? '보내지 못했어요. 다시 눌러 주세요.' : '이미 바뀐 약속이에요.';
}

/** 갈피에게 답한 참석을 그 약속의 만남에 남긴다 — 목록에 없는 끝난 대화방의 만남도 장소 후기 줄이 열린다 */
export function withServerAttendance(meetings: Meeting[], appointmentId: string, attendance: NonNullable<Meeting['attendance']>): Meeting[] {
  if (!meetings.some(m => m.reviewAppointmentId === appointmentId)) return meetings;
  return meetings.map(m => (m.reviewAppointmentId === appointmentId ? { ...m, attendance } : m));
}

/**
 * 서버의 내 장소 후기 자리 — 대화방이 목록에서 사라져도(나감·차단) 그 만남의 장소 후기 줄이 열리게 만남으로 둔다.
 * 이미 있는 만남은 그대로, 모르는 장소 번호는 넣지 않는다 (약속과 만남 리뷰 12-21)
 */
export function withServerVisits(meetings: Meeting[], visits: OwnVenueVisit[]): Meeting[] {
  const known = new Set(meetings.flatMap(m => (m.reviewAppointmentId ? [m.reviewAppointmentId] : [])));
  const added = visits.flatMap((visit): Meeting[] => {
    const venue = MEETING_PLACES.find(p => p.venueId === visit.venueId);
    if (known.has(visit.appointmentId) || !venue) return [];
    return [{ reviewAppointmentId: visit.appointmentId, connectionId: '', date: visit.visitedAt, place: venue.place, address: venue.address,
      venueId: venue.venueId, attendance: 'met', feedbackGiven: false }];
  });
  return added.length ? [...meetings, ...added] : meetings;
}
