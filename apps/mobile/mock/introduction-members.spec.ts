import { afterEach, expect, it } from 'vitest';
import { remainingIntroductions } from '../domain/introduction-criteria';
import { loadNextTastePreview } from './next-taste-preview';
import { nextPreviewLetter, SCENARIOS } from './scenarios';
import { useAppStore } from '../state/app-store';

const store = useAppStore.getState;
afterEach(() => store().loadScenario('firstRun'));

it('같은 요청을 양쪽 조건으로 다시 판단하고 실제 전달 때만 횟수를 쓴다', () => {
  loadNextTastePreview(true, 'oneSided');
  const before = store();
  const request = before.introductionRequest!;
  const remaining = () => remainingIntroductions(store().letters, new Date(), false);
  const count = remaining();
  before.deliverRequestedIntroduction(request.id);
  expect(store().letters).toBe(before.letters);
  expect(store().galpiMessages).toBe(before.galpiMessages);
  expect(remaining()).toBe(count);

  // 같은 가상 수신자가 상대가 확인한 연령 범위에 드는 경계값으로 비교한다.
  useAppStore.setState({ me: { ...before.me, age: 35 } });
  store().deliverRequestedIntroduction(request.id);
  store().deliverRequestedIntroduction(request.id);
  expect(store().introductionRequest).toBeNull();
  expect(remaining()).toBe(count - 1);
  const delivered = store().letters.at(-1)!;
  expect(delivered.profiles[delivered.chosenCandidateId!].name).toBe('민준');
  expect(store().galpiMessages.filter(m => m.kind === 'letter' && m.letterId === delivered.id)).toHaveLength(1);
  expect(store().privateLetterTaste?.appliedTo[delivered.id]).toBeUndefined();
  expect(JSON.stringify(delivered)).not.toMatch(/oneSided|neighborhoodStories|quietConversation|minAge|prefers|offers/);
});

it('표시 이름을 바꿔도 같은 가상 계정은 자기 자신을 소개받지 않는다', () => {
  const now = new Date();
  const sample = SCENARIOS.waiting(now);
  const viewer = { ...sample, localIntroductionViewer: 'c' as const, userName: '임시 별명' };
  const result = nextPreviewLetter(viewer, now, false);
  expect(result?.letters).toHaveLength(1);
  expect(result?.letters?.[0].chosenCandidateId).not.toBe('c');
  expect(nextPreviewLetter({ ...sample, localIntroductionViewer: undefined }, now, false)).toBeUndefined();
});
