import { emptyProfile, type SignupProfile } from '@prologue/shared';
import { describe, expect, it } from 'vitest';
import { fromStored, toStored } from './basic-profile.mapper';

const profile: SignupProfile = {
  ...emptyProfile, introductionName: '하루', photos: ['ignored'], area: '서울 마포구', height: '170.5',
  activity: '직장인', field: '디자인', marriage: '미혼', smoking: '비흡연', drinking: '가끔 마시는 편이에요',
  relationshipPace: '만나는 사람에 따라 달라요', mbti: 'INFP', email: 'me@example.com',
  details: { salary: { value: '5천만원대', visible: true }, company: { value: 'A사', visible: false }, educationLevel: { value: '대학교', visible: true } },
  hobbies: ['산책'], hobbyNote: '빵집', showHobbies: true, activities: [{ value: '마라톤', visible: true }],
  religion: { value: '불교', visible: true }, politicalView: { value: '중도', visible: false },
  targetGender: '', anyAge: false, minAge: '28', maxAge: '36', meetingAreas: ['서울 마포구'], longDistance: '괜찮아요',
};
const facts = (p = profile) => Object.fromEntries(toStored(p, 'female').facts.map((f) => [f.key, f]));

describe('기본 프로필 ↔ 칸', () => {
  it('흡연 라벨은 코드로 저장되고 라벨로 돌아온다', () => {
    expect(facts().smoking).toEqual({ key: 'smoking', value: 'no', letterAllowed: null });
    const back = fromStored({ user: { targetGender: 'male', targetAgeMin: 28, targetAgeMax: 36, region1: '서울 마포구', meetingAreas: [], longDistance: null },
      facts: [{ key: 'smoking', value: 'no', source: 'self', letterAllowed: null }], photos: [], displayName: null });
    expect(back.smoking).toBe('비흡연');
  });

  it('연봉 구간은 income_band 로', () => {
    expect(facts().income_band).toEqual({ key: 'income_band', value: '5천만원대', letterAllowed: true });
  });

  it('공개 스위치는 letterAllowed 로', () => {
    expect(facts().company.letterAllowed).toBe(false);
    expect(facts().education_level).toEqual({ key: 'education_level', value: 'university', letterAllowed: true });
    expect(facts().political_view.letterAllowed).toBe(false);
    expect(facts().hobbies.letterAllowed).toBe(true);
  });

  it('종교는 편지에 싣지 않는다', () => {
    expect(facts().religion).toEqual({ key: 'religion', value: 'buddhist', letterAllowed: false });
  });

  it('소개용 이름은 칸이 아니라 displayName', () => {
    const stored = toStored(profile, 'female');
    expect(stored.displayName).toBe('하루');
    expect(stored.facts.map((f) => f.key)).not.toContain('introduction_name');
  });

  it('상대 성별을 비우면 반대 성별, 연령 무관이면 나이 범위 null', () => {
    expect(toStored(profile, 'female').criteria).toEqual({
      targetGender: 'male', targetAgeMin: 28, targetAgeMax: 36, region1: '서울 마포구', meetingAreas: ['서울 마포구'], longDistance: '괜찮아요',
    });
    expect(toStored({ ...profile, anyAge: true, targetGender: '여성' }, 'female').criteria)
      .toMatchObject({ targetGender: 'female', targetAgeMin: null, targetAgeMax: null });
  });

  it('이메일은 private 칸', () => {
    expect(facts().email).toEqual({ key: 'email', value: 'me@example.com', letterAllowed: null });
  });

  it('저장한 것을 그대로 돌려 읽는다 — 사진·소개용 이름 포함', () => {
    const stored = toStored(profile, 'female');
    const back = fromStored({
      user: { ...stored.criteria },
      facts: stored.facts.map((f) => ({ ...f, source: 'self' as const })),
      photos: [{ id: 'p1', url: 'https://x/1' }], displayName: stored.displayName,
    });
    expect(back).toEqual({ ...profile, targetGender: '남성', religion: { value: '불교', visible: false }, photos: ['https://x/1'], photoIds: ['p1'] });
  });

  it('갈피가 채운 칸과 들은 값은 화면에 넣지 않는다', () => {
    const back = fromStored({ user: { targetGender: 'male', targetAgeMin: null, targetAgeMax: null, region1: '미설정', meetingAreas: [], longDistance: null },
      facts: [{ key: 'company', value: 'B사', source: 'galpi', letterAllowed: true }, { key: 'smoking', value: 'no', source: 'self', letterAllowed: null, heardValue: 'yes' }],
      photos: [], displayName: null });
    expect(back.details.company).toBeUndefined();
    expect(back.smoking).toBe('비흡연');
    expect(back.area).toBe('');
  });
});
