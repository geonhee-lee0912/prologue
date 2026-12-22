/**
 * 편지 동작(공개 동의·그만두기·수락·넘기기·내 이야기)이 서버에 닿지 못했을 때의 안내 — 앱의 안내라 해요체.
 * 화면은 실패하면 닫히지 않고 이 안내를 보이며, 같은 버튼을 다시 누르면 된다 (PR #25 Codex 리뷰)
 */
import { GALPI_FAILURE_TEXT, type GalpiFailure } from './galpi-sync';

export type LetterAction = 'share' | 'withdraw' | 'accept' | 'pass' | 'story' | 'appeal' | 'lead';

const WHAT: Record<LetterAction, string> = {
  share: '공개 동의를 저장하지 못했어요.',
  withdraw: '그만두지 못했어요.',
  accept: '수락하지 못했어요.',
  pass: '넘기지 못했어요.',
  story: '이야기를 저장하지 못했어요.',
  appeal: '사정을 보내지 못했어요.',
  lead: '바꾼 설정을 저장하지 못했어요.',
};

export function letterActionFailureText(action: LetterAction, reason: GalpiFailure): string {
  if (reason === 'login') return GALPI_FAILURE_TEXT.login;
  return `${WHAT[action]} 연결을 확인하고 다시 눌러 주세요.`;
}
