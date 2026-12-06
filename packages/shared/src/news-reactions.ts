/**
 * 익명 소식 반응 (컨셉 v2 7장). 공감과 재미를 섞되 재미 쪽, 사람을 평가하는 표현(🔥·😍·👎 등)은 두지 않는다.
 * 반응은 이 키로 저장한다. 그림(지금은 기기 기본 이모지)은 화면에서만 쓰므로 나중에 바꿔도 달린 반응은 남는다.
 * 한 사람이 한 글에 여러 반응을 달 수 있고, 표현별 숫자는 모두 보인다.
 */
export const NEWS_REACTIONS = {
  heart: { emoji: '❤️', label: '공감해요' },
  care: { emoji: '🫶', label: '마음 보태요' },
  touched: { emoji: '🥹', label: '뭉클해요' },
  thanks: { emoji: '🙏', label: '고마워요' },
  laugh: { emoji: '😂', label: '웃겨요' },
  rofl: { emoji: '🤣', label: '빵 터졌어요' },
  fun: { emoji: '😆', label: '재밌어요' },
  shy: { emoji: '😳', label: '부끄러워요' },
  wow: { emoji: '😮', label: '놀라워요' },
  curious: { emoji: '👀', label: '궁금해요' },
  think: { emoji: '🤔', label: '생각해 볼래요' },
  sad: { emoji: '🥲', label: '슬퍼요' },
  cry: { emoji: '😭', label: '눈물 나요' },
  clap: { emoji: '👏', label: '박수' },
  cheer: { emoji: '🙌', label: '응원해요' },
  luck: { emoji: '🍀', label: '행운을 빌어요' },
  sparkle: { emoji: '✨', label: '반짝여요' },
  warm: { emoji: '☕', label: '따뜻해요' },
  flutter: { emoji: '🎈', label: '설레요' },
  calm: { emoji: '🌙', label: '잔잔해요' },
  book: { emoji: '📚', label: '책 같아요' },
  same: { emoji: '🙋', label: '저도요' },
} as const;

export type NewsReaction = keyof typeof NEWS_REACTIONS;
export const NEWS_REACTION_KEYS = Object.keys(NEWS_REACTIONS) as NewsReaction[];
export const isNewsReaction = (key: string): key is NewsReaction => Object.prototype.hasOwnProperty.call(NEWS_REACTIONS, key);

/**
 * 다른 사람 반응 수에 내 반응을 더해 달린 것만 보인다. 순서는 다른 사람 반응 수로만 정해서(같으면 세트 순서)
 * 내가 누를 때 칩이 손가락 밑에서 자리를 옮기지 않는다
 */
export function reactionTally(others: Partial<Record<NewsReaction, number>>, mine: readonly NewsReaction[]) {
  return NEWS_REACTION_KEYS
    .map(key => ({ key, count: (others[key] ?? 0) + (mine.includes(key) ? 1 : 0), mine: mine.includes(key) }))
    .filter(r => r.count > 0)
    .sort((a, b) => (others[b.key] ?? 0) - (others[a.key] ?? 0) || NEWS_REACTION_KEYS.indexOf(a.key) - NEWS_REACTION_KEYS.indexOf(b.key));
}
