import { expect, it, vi } from 'vitest';
import { authStorage } from '../lib/auth-storage';
import { useAppStore } from '../state/app-store';

vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-secure-store', () => {
  const items = new Map<string, string>();
  return {
    getItemAsync: async (key: string) => items.get(key) ?? null,
    setItemAsync: async (key: string, value: string) => { items.set(key, value); },
    deleteItemAsync: async (key: string) => { items.delete(key); },
  };
});

it('같은 계정 갱신 때는 보존하고 계정 교체·종료 때는 편지·취향·후기·대화 상태를 함께 비운다', async () => {
  const fixture = (sub: string, serial: number) => 'test.' + Buffer.from(JSON.stringify({ sub, serial })).toString('base64url') + '.test';
  const store = useAppStore.getState;
  const enter = () => {
    store().loadScenario('letterOne');
    store().saveLetterTaste('L-one', '나만 아는 기준');
    useAppStore.setState({ venueReviewPreview: true, galpiDraft: '나만 읽는 초안', previewVenueReviews: {
      visit: { appointmentId: 'visit', visitedAt: new Date().toISOString(), venueId: 'cafe', reviewerKey: 'preview-self',
        tags: [], note: '나만 읽는 장소 메모', useForRecommendations: false },
    } });
  };
  const checkCleared = () => {
    expect(store()).toMatchObject({ letters: [], galpiMessages: [], meetings: [], connections: [],
      privateLetterTaste: { corrections: [], appliedTo: {} }, venueReviewPreview: false, previewVenueReviews: {}, galpiDraft: '' });
  };
  await authStorage.setTokens(fixture('one', 1), 'test');
  enter();
  await authStorage.setTokens(fixture('one', 2), 'test');
  expect(store().privateLetterTaste?.corrections[0].text).toBe('나만 아는 기준');
  expect(store().previewVenueReviews.visit?.note).toBe('나만 읽는 장소 메모');
  await authStorage.setTokens(fixture('two', 3), 'test');
  checkCleared();
  enter();
  await authStorage.clear();
  checkCleared();
});
