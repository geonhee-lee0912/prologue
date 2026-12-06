import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useAppStore } from '../state/app-store';

vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-secure-store', () => ({ getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {} }));

const store = useAppStore.getState;
const news = () => store().galpiMessages.find(m => m.id === 'news-ask');

describe('익명 소식 반응 (컨셉 v2 7장)', () => {
  beforeEach(() => store().loadScenario('waiting'));

  it('한 답변에 여러 반응을 달고, 다시 누르면 그 반응만 빠진다', () => {
    store().toggleQuestionReaction('meet-again', 'slow-walk', 'heart');
    store().toggleQuestionReaction('meet-again', 'slow-walk', 'laugh');
    expect(store().questionActivity['meet-again'].reactions['slow-walk']).toEqual(['heart', 'laugh']);
    store().toggleQuestionReaction('meet-again', 'slow-walk', 'heart');
    expect(store().questionActivity['meet-again'].reactions['slow-walk']).toEqual(['laugh']);
  });

  it('세트에 없는 반응·없는 답변에는 달 수 없다', () => {
    store().toggleQuestionReaction('meet-again', 'slow-walk', 'fire');
    store().toggleQuestionReaction('meet-again', 'nope', 'heart');
    store().toggleQuestionReaction('meet-again', 'mine', 'heart');
    expect(store().questionActivity['meet-again']).toBeUndefined();
  });

  it('내 답을 지우면 내 답에 단 반응도 함께 지운다', () => {
    store().saveQuestionAnswer('meet-again', '헤어지고 바로 다음 약속이 궁금했을 때요.', 'post');
    store().toggleQuestionReaction('meet-again', 'mine', 'touched');
    expect(store().questionActivity['meet-again'].reactions.mine).toEqual(['touched']);
    store().deleteQuestionAnswer('meet-again');
    expect(store().questionActivity['meet-again'].reactions.mine).toBeUndefined();
  });
});

describe('갈피 대화의 소식 질문 (컨셉 v2 7장)', () => {
  beforeEach(() => store().loadScenario('newsAsk'));

  it('답한 뒤 소식에 올리면 소식의 내 답이 된다', () => {
    store().answerNewsQuestion('news-ask', '  동네  빵집을 돌아보고 싶어요 ');
    expect(news()).toMatchObject({ answer: '동네 빵집을 돌아보고 싶어요' });
    store().shareNewsAnswer('news-ask', 'posted');
    expect(news()).toMatchObject({ share: 'posted' });
    expect(store().questionActivity['weekend-together'].answer).toBe('동네 빵집을 돌아보고 싶어요');
  });

  it('저만 알게요를 고르면 소식에는 올리지 않는다', () => {
    store().answerNewsQuestion('news-ask', '집에서 영화 보고 싶어요');
    store().shareNewsAnswer('news-ask', 'kept');
    expect(news()).toMatchObject({ share: 'kept' });
    expect(store().questionActivity['weekend-together']).toBeUndefined();
  });

  it('답하기 전이나 소식에 이미 답했으면 올리지 않는다', () => {
    store().shareNewsAnswer('news-ask', 'posted');
    expect(news()).not.toHaveProperty('share');
    store().saveQuestionAnswer('weekend-together', '소식에 먼저 쓴 답', 'post');
    store().answerNewsQuestion('news-ask', '갈피에게 한 답');
    store().shareNewsAnswer('news-ask', 'posted');
    expect(news()).not.toHaveProperty('share');
    expect(store().questionActivity['weekend-together'].answer).toBe('소식에 먼저 쓴 답');
  });

  it('소식에 쓴 답을 갈피가 읽는 설정은 정하지 않으면 켜져 있고 끌 수 있다', () => {
    expect(store().settings.newsToGalpi).toBeUndefined();
    store().setSetting('newsToGalpi', false);
    expect(store().settings.newsToGalpi).toBe(false);
  });
});
