import { selectLocalIntroduction, type LocalIntroductionCandidate } from '@prologue/shared/local-introduction';
import type { IntroductionCriteria } from '../domain/introduction-criteria';
import type { FirstMeetingPreference } from '../domain/letter-taste';
import type { AppState, LetterProfile } from '../domain/types';

type ProfileKey = 'a' | 'b' | 'c';
type MemberKey = ProfileKey | 'reader';
type PreviewMember = Omit<LocalIntroductionCandidate, 'age' | 'key'>;

// 가상 회원이 확인한 소개용 단서다. 화면에 쓰는 프로필·편지 원문과 별도로 둔다.
const available = {
  verified: true, paused: false, blocked: [], introduced: [],
  targetGender: null, minAge: null, maxAge: null, longDistance: '상황에 따라 달라요',
};
const members: Record<MemberKey, PreviewMember> = {
  reader: { ...available, gender: '여성', meetingAreas: ['서울 마포구'],
    prefers: ['walkTogether', 'quietConversation', 'listen'], offers: ['neighborhoodStories', 'walkTogether'] },
  c: { ...available, gender: '남성', minAge: 27, maxAge: 34, meetingAreas: ['서울 마포구', '서울 서대문구'],
    prefers: ['walkTogether', 'neighborhoodStories'], offers: ['walkTogether', 'neighborhoodStories'],
    feedbackFit: 'walk', firstMeeting: 'walkTogether' },
  b: { ...available, gender: '남성', minAge: 26, maxAge: 39, meetingAreas: ['서울 성동구', '서울 중구', '서울 마포구'],
    prefers: ['neighborhoodStories'], offers: ['listen', 'neighborhoodStories'], feedbackFit: 'listen' },
  a: { ...available, gender: '남성', minAge: 26, maxAge: 37, meetingAreas: ['서울 마포구', '서울 서대문구'],
    prefers: ['neighborhoodStories'], offers: ['quietConversation', 'neighborhoodStories'], firstMeeting: 'quietConversation' },
};

const candidateKeys: readonly ProfileKey[] = ['c', 'b', 'a'];

export function selectPreviewIntroduction(
  state: AppState,
  profiles: Record<ProfileKey, LetterProfile>,
  criteria: IntroductionCriteria | undefined,
  feedback: readonly string[],
  firstMeeting?: FirstMeetingPreference,
) {
  const key = state.localIntroductionViewer;
  if (!key || !Object.hasOwn(members, key)) return;
  const sample = members[key];
  // 과거 양쪽 시점 미리보기는 상대를 공통 키 'partner'로 담았다.
  const introduced = state.letters.flatMap(letter => letter.candidates.map(candidate => {
    if (candidate.id !== 'partner') return candidate.id;
    if (letter.id === 'L-next' && key === 'reader') return 'b';
    if (letter.id === 'L-for-doyun' && key === 'b') return 'reader';
    return candidate.id;
  }));
  const viewer = {
    ...sample, key, age: state.me.age, paused: state.settings.pauseLetters, introduced,
    ...(criteria && {
      targetGender: criteria.targetGender || null,
      minAge: !criteria.anyAge && criteria.minAge ? Number(criteria.minAge) : null,
      maxAge: !criteria.anyAge && criteria.maxAge ? Number(criteria.maxAge) : null,
      meetingAreas: criteria.meetingAreas, longDistance: criteria.longDistance,
    }),
  };
  // 예전 연결 예시는 상대 키 없이 공개 이름만 보관했다. 그 연결 역시 다시 보내지 않는다.
  const candidates = candidateKeys
    .filter(id => !state.connections.some(room => room.name === profiles[id].name))
    .map(id => ({ ...members[id], key: id, age: profiles[id].age }));
  // 같은 민준 예시가 만날 나이 범위를 다르게 확인한 비교 장면이다.
  const pool = state.localIntroductionPool === 'oneSided'
    ? candidates.filter(candidate => candidate.key === 'a').map(candidate => ({ ...candidate, minAge: 35 }))
    : candidates;
  const decision = selectLocalIntroduction(viewer, pool, { feedback, firstMeeting });
  if (!decision) return;
  const chosen = pool.find(candidate => candidate.key === decision.key);
  if (chosen) return { ...decision, key: chosen.key };
}
