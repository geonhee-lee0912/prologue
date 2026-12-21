/**
 * 사람 대화방 동작(끝내기·끝났어요·나가기·신고)이 서버에 닿지 못했을 때의 안내 — 편지 동작과 같은 틀 (letter-action).
 * 화면은 실패하면 닫히지 않고 이 안내를 보이며, 같은 버튼을 다시 누르면 된다. 문구는 운영자 확인 전 초안
 */
import { GALPI_FAILURE_TEXT, type GalpiFailure } from './galpi-sync';

export type RoomAction = 'end' | 'faded' | 'leave' | 'report';

const WHAT: Record<RoomAction, string> = {
  end: '대화를 끝내지 못했어요.',
  faded: '알리지 못했어요.',
  leave: '나가지 못했어요.',
  report: '신고를 보내지 못했어요.',
};

export function roomActionFailureText(action: RoomAction, reason: GalpiFailure): string {
  if (reason === 'login') return GALPI_FAILURE_TEXT.login;
  return `${WHAT[action]} 연결을 확인하고 다시 눌러 주세요.`;
}
