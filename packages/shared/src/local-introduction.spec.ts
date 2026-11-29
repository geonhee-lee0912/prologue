import { describe, expect, it } from 'vitest';
import { selectLocalIntroduction, type LocalIntroductionCandidate, type LocalIntroductionMember } from './local-introduction';
import { POLICY } from './policy';

const viewer: LocalIntroductionMember = {
  key: 'reader', age: 29, gender: '여성', verified: true, paused: false,
  targetGender: '남성', minAge: 27, maxAge: 35, meetingAreas: ['서울 마포구'], longDistance: '어려워요',
  prefers: ['동네 산책'], offers: ['책 이야기'], blocked: [], introduced: [],
};

function member(key: string, changes: Partial<LocalIntroductionCandidate> = {}): LocalIntroductionCandidate {
  return {
    key, age: 32, gender: '남성', verified: true, paused: false,
    targetGender: '여성', minAge: 29, maxAge: 34, meetingAreas: ['서울 마포구'], longDistance: '괜찮아요',
    prefers: ['책 이야기'], offers: ['동네 산책'], blocked: [], introduced: [], ...changes,
  };
}

describe('두 사람이 서로를 알아갈 근거가 있는 1:1 소개', () => {
  const other = member('neighbor');

  it('양쪽의 조건과 서로 다른 방향의 단서가 맞으면 선택한 가상 회원 키만 돌려준다', () => {
    expect(selectLocalIntroduction(viewer, [other])).toStrictEqual({ key: other.key });
    expect(selectLocalIntroduction(other, [viewer])).toStrictEqual({ key: viewer.key });
  });

  it.each([
    { verified: false }, { paused: true }, { age: 18 }, { age: 42 },
    { gender: '' }, { gender: '여성' }, { targetGender: '남성' }, { minAge: 30 }, { maxAge: 28 },
    { offers: [] }, { prefers: [] }, { prefers: ['사진 이야기'] }, { offers: ['동네 책방'] },
    { key: viewer.key }, { blocked: [viewer.key] }, { introduced: [viewer.key] },
  ])('후보의 조건이나 단서가 어긋나면 양방향에서 보류한다 %o', change => {
    const ineligible = member(other.key, change);
    expect(selectLocalIntroduction(viewer, [ineligible])).toBeUndefined();
    expect(selectLocalIntroduction(ineligible, [viewer])).toBeUndefined();
  });

  it('인증·본인 성별·희망 나이의 누락을 추정하거나 무제한으로 해석하지 않는다', () => {
    const missing = { verified: undefined, targetGender: undefined, minAge: undefined };
    for (const field of Object.keys(missing)) {
      const incomplete = { ...other, [field]: undefined };
      expect(selectLocalIntroduction(viewer, [incomplete])).toBeUndefined();
    }
    expect(selectLocalIntroduction(viewer, [{ ...other, gender: '' }])).toBeUndefined();
    expect(selectLocalIntroduction(viewer, [{ ...other, minAge: null, maxAge: null, targetGender: null }]))
      .toEqual({ key: other.key });
  });

  it('상대만 장거리가 어렵다고 해도 적용하고, 확인할 지역이 없으면 보류한다', () => {
    const flexible = { ...viewer, longDistance: '괜찮아요' };
    const far = member('far', { longDistance: '어려워요', meetingAreas: ['부산 동구'] });
    expect(selectLocalIntroduction(flexible, [far])).toBeUndefined();
    expect(selectLocalIntroduction({ ...flexible, meetingAreas: [] }, [other, far])?.key).toBe(other.key);
    expect(selectLocalIntroduction({ ...flexible, meetingAreas: [] }, [far])).toBeUndefined();
    expect(selectLocalIntroduction(flexible, [{ ...far, longDistance: '괜찮아요' }])?.key).toBe(far.key);
  });

  it('같은 광역 지역은 후보로 두고 정확히 겹치는 지역을 먼저 고른다', () => {
    const adjacent = member('nearby', { meetingAreas: ['서울 용산구'] });
    expect(selectLocalIntroduction(viewer, [adjacent])?.key).toBe(adjacent.key);
    expect(selectLocalIntroduction(viewer, [adjacent, other])?.key).toBe(other.key);
  });

  it('최근 피드백 중 실제로 후보를 바꾼 항목만 반환한다', () => {
    const walker = member('walker', { feedbackFit: 'walk' });
    const listener = member('listener', { feedbackFit: 'listen' });
    expect(selectLocalIntroduction(viewer, [walker, listener], { feedback: ['missing', 'listen', 'walk'] }))
      .toStrictEqual({ key: listener.key, appliedFeedback: 'listen' });
    expect(selectLocalIntroduction(viewer, [walker, listener], { feedback: ['walk'] }))
      .toStrictEqual({ key: walker.key });
  });

  it('더 최근에 고친 첫 만남 취향이 피드백의 선택을 바꿀 때는 정정만 반영한다', () => {
    const walker = member('walker', { firstMeeting: 'walk' });
    const listener = member('listener', { firstMeeting: 'talk', feedbackFit: 'listen' });
    const pool = [walker, listener];
    expect(selectLocalIntroduction(viewer, pool, { feedback: ['listen'], firstMeeting: 'walk' }))
      .toStrictEqual({ key: walker.key, appliedFirstMeeting: 'walk' });
    expect(selectLocalIntroduction(viewer, pool, { feedback: ['listen'], firstMeeting: 'talk' }))
      .toStrictEqual({ key: listener.key, appliedFeedback: 'listen' });
    expect(selectLocalIntroduction(viewer, [listener], { feedback: ['listen'], firstMeeting: 'talk' }))
      .toStrictEqual({ key: listener.key });
  });

  it('취향 정정과 피드백은 한쪽에서 소개 근거를 찾을 수 없는 후보를 되살리지 않는다', () => {
    const oneWay = member('one-way', { prefers: [], feedbackFit: 'listen', firstMeeting: 'talk' });
    const preference = { feedback: ['listen'], firstMeeting: 'talk' };
    expect(selectLocalIntroduction(viewer, [oneWay], preference)).toBeUndefined();
    expect(selectLocalIntroduction(viewer, [oneWay, other], preference)).toStrictEqual({ key: other.key });
  });

  it('앞선 후보들의 양방향 근거가 부족해도 뒤에 남은 적합 후보를 소개한다', () => {
    const unconvincing = Array.from({ length: POLICY.introduction.llmCandidateLimit },
      (_, index) => member('sample-' + index, { offers: [] }));
    expect(selectLocalIntroduction(viewer, unconvincing)).toBeUndefined();
    expect(selectLocalIntroduction(viewer, [...unconvincing, other])).toStrictEqual({ key: other.key });
  });

  it('앞에 적합한 사람이 많아도 개인별 피드백과 고친 취향에 맞는 후순위 후보를 함께 검토한다', () => {
    const usual = Array.from({ length: POLICY.introduction.llmCandidateLimit },
      (_, index) => member('usual-' + index, { feedbackFit: 'walk', firstMeeting: 'walk' }));
    const listener = member('listener', { feedbackFit: 'listen', firstMeeting: 'talk' });
    const cafe = member('cafe', { firstMeeting: 'cafe' });
    const candidates = [...usual, listener, cafe];
    const feedback = ['listen', 'walk'];
    expect(selectLocalIntroduction(viewer, candidates)).toStrictEqual({ key: usual[0].key });
    expect(selectLocalIntroduction(viewer, candidates, { firstMeeting: 'cafe' }))
      .toStrictEqual({ key: cafe.key, appliedFirstMeeting: 'cafe' });
    expect(selectLocalIntroduction(viewer, candidates, { feedback, firstMeeting: 'talk' }))
      .toStrictEqual({ key: listener.key, appliedFeedback: 'listen' });
    expect(selectLocalIntroduction(viewer, candidates, { feedback, firstMeeting: 'cafe' }))
      .toStrictEqual({ key: cafe.key, appliedFirstMeeting: 'cafe' });
  });
});
