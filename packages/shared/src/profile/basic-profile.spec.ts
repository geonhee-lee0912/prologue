import { describe, expect, it } from 'vitest';
import { drinkingChoices, emptyProfile, isBasicProfileComplete, profileIssues, validAgeRange, type SignupProfile } from './basic-profile';

const complete: SignupProfile = {
  ...emptyProfile, photos: ['local-photo'], area: '서울 마포구', height: '170.5',
  activity: '학생', marriage: '결혼 경험 없음', smoking: '비흡연',
  drinking: '가끔 마셔요', relationshipPace: '사람에 따라 달라요',
  mbti: '모르겠어요', details: { major: { value: '디자인', visible: false } },
};

describe('기본 프로필 필수 항목', () => {
  it('필수 정보만 작성해도 완료이고 사진·키가 빠지면 아니다', () => {
    expect(profileIssues(complete)).toEqual([]);
    expect(isBasicProfileComplete(complete)).toBe(true);
    expect(profileIssues({ ...complete, photos: [], height: '' })).toEqual(['대표 사진', '키(cm)']);
  });

  it('직접 정한 나이 범위는 양쪽 모두 성인이며 순서가 맞아야 한다', () => {
    expect(validAgeRange({ anyAge: false, minAge: '25', maxAge: '35' })).toBe(true);
    expect(validAgeRange({ anyAge: false, minAge: '18', maxAge: '35' })).toBe(false);
    expect(validAgeRange({ anyAge: false, minAge: '36', maxAge: '35' })).toBe(false);
    expect(validAgeRange({ anyAge: true, minAge: '', maxAge: '' })).toBe(true);
  });

  it('옛 음주 라벨은 그 값일 때만 선택지에 남는다', () => {
    expect(drinkingChoices('가끔 마셔요')).toContain('가끔 마셔요');
    expect(drinkingChoices('술은 마시지 않아요')).not.toContain('가끔 마셔요');
  });

  it('미혼이 아니면 자녀 여부, 자녀가 있으면 동거·양육이 필요하다', () => {
    expect(profileIssues({ ...complete, marriage: '이혼' })).toEqual(['자녀 여부']);
    expect(profileIssues({ ...complete, marriage: '이혼', children: '있음' })).toEqual(['자녀 동거 여부', '직접 양육 여부']);
  });
});
