import { describe, expect, it } from 'vitest';
import { emptyProfile, letterDetails, profileIssues, type SignupProfile } from './signup-profile';

const complete: SignupProfile = {
  ...emptyProfile, photos: ['local-photo'], area: '서울 마포구', height: '170.5',
  activity: '학생', marriage: '결혼 경험 없음', smoking: '비흡연', targetGender: '여성', anyAge: true,
};

describe('홈 진입 전 프로필', () => {
  it('필수 정보만 작성해도 저장할 수 있고 키와 사진은 필요하다', () => {
    expect(profileIssues(complete)).toEqual([]);
    expect(profileIssues({ ...complete, height: '', photos: [] })).toEqual(['대표 사진', '키(cm)']);
  });

  it('일하는 사람은 분야를 선택하고 소개 대상은 직접 확인한다', () => {
    expect(profileIssues({ ...complete, activity: '직장인', targetGender: '' })).toEqual(['일의 분야', '상대 성별']);
    expect(profileIssues({ ...complete, activity: '직장인', field: '교육' })).toEqual([]);
  });

  it('직접 정한 나이 범위는 양쪽 모두 성인이며 순서가 맞아야 한다', () => {
    const range = { ...complete, anyAge: false, minAge: '19', maxAge: '32' };
    expect(profileIssues(range)).toEqual([]);
    expect(profileIssues({ ...range, minAge: '18' })).toEqual(['상대 연령 범위']);
    expect(profileIssues({ ...range, minAge: '33' })).toEqual(['상대 연령 범위']);
  });

  it('키와 추가 정보는 편지에 공개한 항목만 담긴다', () => {
    const profile = {
      ...complete, details: { company: { value: '회사', visible: false } },
      activities: [{ value: '작곡', visible: true }], hobbies: ['독서'], hobbyNote: '여행 에세이',
    };
    expect(letterDetails(profile)).toEqual(['작곡']);
    expect(letterDetails({ ...profile, showHeight: true, showHobbies: true })).toContain('170.5cm');
  });
});
