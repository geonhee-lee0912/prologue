import { LETTER_TASTE_PREVIEW_REPLY } from '../domain/letter-taste';
import { useAppStore } from '../state/app-store';

/** 기기 프레임에서만 예시 지연을 건너뛴다. 선정·저장·전달은 앱과 같은 액션을 지난다. */
export function loadNextTastePreview(corrected: boolean, pool?: 'oneSided'): string | undefined {
  const state = useAppStore.getState;
  state().loadScenario('letterOne');
  // 무료 편지는 주 1통이므로 앞 편지는 일주일 전에 받은 것으로 둔다 (컨셉 v2 3.2, 에이전트 설계 2장)
  useAppStore.setState({ letters: state().letters.map((letter, i) => i > 0 ? letter
    : { ...letter, sentAt: new Date(Date.parse(letter.sentAt) - 7 * 86_400_000).toISOString() }) });
  const first = state().letters[0];
  if (corrected && !state().saveLetterTaste(first.id, LETTER_TASTE_PREVIEW_REPLY)) return;
  state().answerLetter(first.id, 'pass');
  if (!state().requestNextIntroduction()) return;
  const request = state().introductionRequest;
  if (!request) return;
  if (pool) useAppStore.setState({ localIntroductionPool: pool });
  state().deliverRequestedIntroduction(request.id);
  return state().letters.find(letter => letter.id !== first.id)?.id;
}
