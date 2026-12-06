import { describe, expect, it } from 'vitest';
import { NEWS_REACTION_KEYS, NEWS_REACTIONS, isNewsReaction, reactionTally } from './news-reactions';

describe('익명 소식 반응', () => {
  it('20여 개이고 사람을 평가하는 이모지는 없다', () => {
    expect(NEWS_REACTION_KEYS.length).toBeGreaterThanOrEqual(20);
    const emoji = Object.values(NEWS_REACTIONS).map(r => r.emoji);
    for (const banned of ['🔥', '😍', '👎', '💩', '🤢', '😡', '💯']) expect(emoji).not.toContain(banned);
    expect(new Set(emoji).size).toBe(emoji.length);
  });

  it('모르는 키는 반응이 아니다', () => {
    expect(isNewsReaction('heart')).toBe(true);
    expect(isNewsReaction('fire')).toBe(false);
    expect(isNewsReaction('toString')).toBe(false);
  });

  it('달린 것만 보이고 내 반응을 더하되, 순서는 다른 사람 반응 수로만 정한다', () => {
    expect(reactionTally({ laugh: 2, heart: 3, sad: 0 }, ['curious', 'laugh'])).toEqual([
      { key: 'heart', count: 3, mine: false },
      { key: 'laugh', count: 3, mine: true },
      { key: 'curious', count: 1, mine: true },
    ]);
    // 같은 수면 세트 순서, 내가 누른 것은 순서를 바꾸지 않는다
    expect(reactionTally({ flutter: 3, heart: 3 }, ['flutter']).map(r => r.key)).toEqual(['heart', 'flutter']);
  });
});
