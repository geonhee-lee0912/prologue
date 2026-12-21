/** 사람 대화방을 열어 둔 동안 새 메시지를 묻는 간격 — 갈피 대화와 같다 (사람과의 대화 설계 2·9장) */
import { GALPI_POLL_MS } from './galpi-sync';
import type { Connection } from './types';

export const ROOM_POLL_MS = GALPI_POLL_MS;

/** 서버 계정의 끝나지 않은 대화방만 — 끝난 대화에는 새 메시지가 오지 않는다 */
export function shouldPollRoom(room: Connection | undefined, serverRooms: boolean): boolean {
  return serverRooms && !!room && !room.ended;
}
