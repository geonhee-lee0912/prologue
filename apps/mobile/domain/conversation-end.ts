/**
 * 대화를 끝내는 두 길 — 컨셉 v2 4.1·4.2 ④ (운영자 결정 12-06)
 *
 * - 정중히 끝내기: 누르면 갈피가 상대에게 부드럽게 대신 전한다. 이 길로 끝내면 무시가 아니다
 * - 말없이 사라짐: 대화가 성립한 뒤에는 시계로 판정하지 않는다. 내 메시지 뒤로 정해진 날수만큼 답이 없으면
 *   남겨진 나에게만 "끝났는지 알려 주기"를 보이고, 내가 알려 줄 때만 센다. 사라진 쪽에는 아무것도 보이지 않는다
 */
import { POLICY } from '@prologue/shared/policy';
import { connectionTicketOutcome } from './ticket-wallet';
import type { Connection } from './types';

const DAY = 86_400_000;

/** 정중히 끝낸 쪽 대신 갈피가 상대에게 전하는 말. 사람 대화를 갈피는 읽지 않으므로 대화 내용은 말하지 않는다 */
export const POLITE_END_NOTE = '이번 대화는 여기서 마무리하고 싶다는 말을 갈피에게 전해 왔어요. 누구의 잘못도 아니에요. 다음 소개는 갈피가 이어서 찾을게요.';
export const politeEndNoteFrom = (name: string) => `${name} 님이 ${POLITE_END_NOTE}`;

/** 대화의 마지막 차례. 약속 제안도 답이다 — 상대가 약속으로 답했으면 기다리는 쪽은 상대다 */
const lastTurn = (room: Connection) => room.messages.filter(m => m.from !== 'system').at(-1);

/** 내 마지막 말 뒤로 지난 날수. 마지막 차례가 내 말이 아니면 null */
export function daysSinceMyLastTurn(room: Connection, now: Date): number | null {
  const last = lastTurn(room);
  return last?.from === 'me' ? Math.floor((+now - Date.parse(last.at)) / DAY) : null;
}

/** 남겨진 나에게 "끝났는지 알려 주기"를 보일 때인가 — 내가 마지막으로 보낸 말 뒤로 정해진 날수 동안 답이 없을 때 */
export function fadeCheckDue(room: Connection, now: Date): boolean {
  if (room.ended || connectionTicketOutcome(room, now).stage !== 'established') return false;
  const last = lastTurn(room);
  if (!last || last.from !== 'me' || room.fadeCheckDismissedFor === last.id) return false;
  return +now - Date.parse(last.at) >= POLICY.conduct.fadeNoticeDays * DAY;
}

/** "더 기다릴게요" — 내가 새로 말하고 다시 답이 없을 때까지 묻지 않는다 */
export function dismissFadeCheck(room: Connection): Connection {
  const last = lastTurn(room);
  return last ? { ...room, fadeCheckDismissedFor: last.id } : room;
}
