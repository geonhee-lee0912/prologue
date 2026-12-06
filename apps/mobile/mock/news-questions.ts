import type { NewsReaction } from '@prologue/shared';

// 소식 화면 검토용. 게시물에는 작성자 프로필·사용자 ID가 들어가지 않는다. 성별만 보이고 연령대는 두지 않는다 (컨셉 v2 7장)
export type AnonymousGender = 'female' | 'male';
type AnonymousReply = { key: string; postedAt: string; text: string; gender: AnonymousGender; reactions: Partial<Record<NewsReaction, number>> };

export const newsQuestions: { id: string; prompt: string; replies: AnonymousReply[] }[] = [{
  id: 'meet-again',
  prompt: '첫 만남이 끝나고, 어떤 순간에 한 번 더 만나고 싶었어요?',
  replies: [
    { key: 'unfinished-story', postedAt: '2026-11-12T08:30:00Z', text: '집에 가는 길에 아까 하던 얘기의 뒷부분이 궁금해졌을 때요.', gender: 'female', reactions: { heart: 3, curious: 2, same: 1 } },
    { key: 'slow-walk', postedAt: '2026-11-13T11:20:00Z', text: '역까지 가는 길에 둘 다 괜히 천천히 걸었을 때요.', gender: 'male', reactions: { flutter: 4, heart: 3, shy: 2 } },
    { key: 'next-time', postedAt: '2026-11-12T12:10:00Z', text: '제가 좋아한다고 한 빵집을 기억하고 다음에 같이 가자고 했을 때요.', gender: 'female', reactions: { touched: 2 } },
  ],
}, {
  id: 'shared-playlist',
  prompt: '같이 걷는 길에 들려주고 싶은 노래가 있나요?',
  replies: [],
}, {
  id: 'weekend-together',
  prompt: '둘이서 아무 계획 없는 토요일을 보낸다면 뭘 하고 싶어요?',
  replies: [
    { key: 'market', postedAt: '2026-11-11T02:15:00Z', text: '같이 시장에 가서 저녁거리를 고르고 싶어요.', gender: 'male', reactions: { warm: 2, same: 1 } },
    { key: 'bus', postedAt: '2026-11-13T06:45:00Z', text: '마침 오는 버스를 타고 처음 보는 동네에서 내려보고 싶어요.', gender: 'female', reactions: { fun: 2, luck: 1 } },
  ],
}, {
  id: 'small-kindness',
  prompt: '오래 기억에 남은 작은 다정함이 있나요?',
  replies: [
    { key: 'song', postedAt: '2026-11-12T09:05:00Z', text: '지나가듯 좋다고 한 노래를 기억했다가 보내줬어요.', gender: 'female', reactions: { touched: 3, heart: 2 } },
  ],
}];

export const exampleComments: Record<string, Record<string, { key: string; text: string; gender: AnonymousGender }[]>> = {
  'meet-again': {
    'unfinished-story': [
      { key: 'remember', text: '저도 다음 날 문득 그 얘기가 생각날 때가 있어요.', gender: 'male' },
      { key: 'dessert', text: '저는 그래서 디저트 먹으러 가자고 한 적 있어요.', gender: 'female' },
    ],
  },
};

export function findReportablePost(questionId: string, answerKey: string, commentKey?: string) {
  const answer = findNewsQuestion(questionId)?.replies.find(reply => reply.key === answerKey);
  if (!answer || commentKey === undefined) return answer;
  return exampleComments[questionId]?.[answerKey]?.find(comment => comment.key === commentKey);
}

export function latestAnonymousReply(replies: AnonymousReply[]) {
  return replies.reduce<AnonymousReply | undefined>((latest, reply) =>
    !latest || reply.postedAt > latest.postedAt ? reply : latest, undefined);
}

export function findNewsQuestion(id: string) {
  return newsQuestions.find(question => question.id === id);
}
