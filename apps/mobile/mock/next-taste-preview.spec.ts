import { afterEach, expect, it } from 'vitest';
import { useAppStore } from '../state/app-store';
import { loadNextTastePreview } from './next-taste-preview';

const store = useAppStore.getState;
afterEach(() => store().loadScenario('firstRun'));

it('서로의 조건이 맞지 않으면 대기 요청을 유지하고 다른 미리보기에는 영향을 주지 않는다', () => {
  expect(loadNextTastePreview(true, 'oneSided')).toBeUndefined();
  const pending = store().introductionRequest;
  expect(pending?.kind).toBe('next');
  expect(store().letters).toHaveLength(1);
  expect(store().letters[0].status).toBe('passed');
  expect(store().privateLetterTaste?.appliedTo).toEqual({});

  store().deliverRequestedIntroduction(pending!.id);
  expect(store().introductionRequest).toBe(pending);
  expect(store().galpiMessages.filter(message => message.kind === 'letter')).toHaveLength(1);
  store().cancelIntroductionRequest();
  expect(store().introductionRequest).toBeNull();
  expect(store().requestNextIntroduction()).toBe(true);
  const retried = store().introductionRequest!;
  expect(retried.id).not.toBe(pending!.id);
  store().deliverRequestedIntroduction(pending!.id);
  store().deliverRequestedIntroduction(retried.id);
  expect(store().introductionRequest).toBe(retried);
  expect(store().letters).toHaveLength(1);

  const nextId = loadNextTastePreview(true);
  expect(nextId).toBeDefined();
  expect(store().letters[1].id).toBe(nextId);
  expect(store().introductionRequest).toBeNull();
});
