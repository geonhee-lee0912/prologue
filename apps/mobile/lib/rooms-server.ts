/**
 * 사람 대화방 서버 연결 (사람과의 대화 설계 6·7장) — 목록, 메시지 받기·보내기, 끝내기, 끝났어요, 나가기, 신고.
 * 로그인 토큰이 없으면 서버를 부르지 않는다. 이 파일의 함수는 throw 하지 않는다 — 실패는 이유로 돌려준다
 */
import type { AppointmentResultDto, DeclineAppointmentInput, PersonMessageDto, ProposeAppointmentInput, RoomDto, RoomMessagesDto, RoomReportInput, RoomsDto, SendPersonMessageInput } from '@prologue/shared';
import type { GalpiFailure } from '../domain/galpi-sync';
import { withRoomPhotoBase } from '../domain/rooms-server';
import { API_BASE_URL, api } from './api';
import { authStorage } from './auth-storage';
import { galpiFailure } from './galpi-server';

export type RoomServerResult<T> = { kind: 'ok'; value: T } | { kind: 'failed'; reason: GalpiFailure };

export async function call<T>(run: (token: string) => Promise<T>): Promise<RoomServerResult<T>> {
  try {
    const token = await authStorage.getAccessToken();
    if (!token) return { kind: 'failed', reason: 'login' };
    return { kind: 'ok', value: await run(token) };
  } catch (error) {
    return { kind: 'failed', reason: galpiFailure(error) };
  }
}

export const fetchServerRooms = () => call(async (token): Promise<RoomsDto> => {
  const value = await api.rooms(token);
  return { rooms: value.rooms.map(room => withRoomPhotoBase(room, API_BASE_URL)) };
});
export const fetchRoomMessages = (roomId: string, after?: string) => call((token): Promise<RoomMessagesDto> => api.roomMessages(token, roomId, after));
export const sendServerRoomMessage = (roomId: string, input: SendPersonMessageInput) => call((token): Promise<PersonMessageDto> => api.roomSend(token, roomId, input));
export const endServerRoom = (roomId: string) => call(async (token): Promise<RoomDto> => withRoomPhotoBase(await api.roomEnd(token, roomId), API_BASE_URL));
export const fadeServerRoom = (roomId: string) => call(async (token): Promise<RoomDto> => withRoomPhotoBase(await api.roomFaded(token, roomId), API_BASE_URL));
export const leaveServerRoom = (roomId: string) => call(token => api.roomLeave(token, roomId));
export const reportServerRoom = (roomId: string, input: RoomReportInput) => call(token => api.roomReport(token, roomId, input));
export const proposeServerAppointment = (roomId: string, input: ProposeAppointmentInput) => call((token): Promise<AppointmentResultDto> => api.roomPropose(token, roomId, input));
export const acceptServerAppointment = (roomId: string, appointmentId: string) => call((token): Promise<AppointmentResultDto> => api.roomAccept(token, roomId, appointmentId));
export const declineServerAppointment = (roomId: string, appointmentId: string, input: DeclineAppointmentInput) =>
  call((token): Promise<AppointmentResultDto> => api.roomDecline(token, roomId, appointmentId, input));
export const cancelServerAppointment = (roomId: string, appointmentId: string) => call((token): Promise<AppointmentResultDto> => api.roomCancel(token, roomId, appointmentId));
