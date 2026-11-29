import { scrubForStorage } from '@prologue/shared';
import { isLetterClosed } from './letters';
import type { AppState, Letter } from './types';

export const LETTER_TASTE_EXAMPLE = '산책보다 조용히 이야기하는 게 좋은 거야';
export const LETTER_TASTE_PREVIEW_REPLY = '산책을 자주 하긴 하는데, 소개받을 때는 조용한 데 앉아서 오래 얘기하는 게 더 좋아요.';
export const LETTER_TASTE_LIMIT = 200;

/** 현재 수신자 전용 상태. 편지·상대 프로필·사람 대화에는 복사하지 않는다. */
export interface PrivateLetterTaste {
  corrections: { letterId: string; text: string }[];
  appliedTo: Record<string, string>;
}

export const emptyLetterTaste = (): PrivateLetterTaste => ({ corrections: [], appliedTo: {} });

export function editableTasteReason(letter: Letter | undefined, ended: boolean, now: Date) {
  if (!letter || isLetterClosed(letter, now, ended)) return;
  const chosen = letter.candidates.find(c => c.id === letter.chosenCandidateId);
  return chosen?.introductionReason?.trim() || chosen?.storyLine.trim() || undefined;
}

export function correctedLetterTaste(state: AppState, letterId: string, draft: string, now: Date): PrivateLetterTaste | undefined {
  const letter = state.letters.find(l => l.id === letterId);
  const ended = state.connections.some(room => room.letterId === letterId && room.ended);
  const text = draft.trim();
  if (!editableTasteReason(letter, ended, now) || !text || text.length > LETTER_TASTE_LIMIT) return;
  const previous = state.privateLetterTaste ?? emptyLetterTaste();
  return { ...previous, corrections: [{ letterId, text: scrubForStorage(text).text }, ...previous.corrections.filter(c => c.letterId !== letterId)] };
}

export type FirstMeetingPreference = 'quietConversation' | 'walkTogether';

/** 예시 편지에 공개 근거가 있는 두 만남 방식에 한해, 직접 밝힌 선호만 읽는다. */
export function firstMeetingPreference(text?: string): FirstMeetingPreference | undefined {
  if (!text || /[?？"'“”‘’]/u.test(text)) return;
  const clauses = text.trim().replace(/[.!。]+$/u, '').split(/[,，.!。\n]|지만|는데|한데/u).map(value => value.trim()).filter(Boolean);
  const last = clauses.at(-1)?.replace(/\s+/gu, '').replace(/^(?:저는|전|나는|난)/u, '');
  if (!last) return;

  const context = /^(?:소개(?:를)?받을때|소개팅(?:할때)?|첫만남|처음만날때|처음만나는날|다음소개)(?:에서|에|엔|는|은|이라면|라면)*/u;
  const contrast = /^(?:산책|걷는것|걷는거)보다(?:는)?/u;
  if (clauses.length > 1 && !context.test(last) && !contrast.test(last)) return;
  const statement = last.replace(context, '').replace(contrast, '');
  // 질문·부정·부연이 남으면 선호를 단정하지 않는다. 취미나 장소 평가도 별도 정보다.
  const ending = /(?:(?:하는|나누는|걷는)(?:게|걸|것이|것을|편이)(?:더)?(?:좋아요|좋아|좋은거야|좋아해요|편해요|편해)|(?:하고|나누고|걷고)싶(?:어요|어))$/u;
  const end = statement.match(ending);
  if (!end || end.index === undefined) return;
  const activity = statement.slice(0, end.index);
  if (/^(?:조용히|차분히|(?:조용한|한적한|차분한)(?:곳|데|자리|카페)(?:에서|에|서)?)(?:앉아서|앉아|마주앉아|오래|오랫동안|둘이|함께|천천히|편하게)*(?:이야기|얘기|대화)(?:를)?$/u.test(activity)) {
    return 'quietConversation';
  }
  if (context.test(last) && /^(?:함께|둘이|나란히|같이)?(?:산책|동네를|공원을)$/u.test(activity)) {
    return 'walkTogether';
  }
}
