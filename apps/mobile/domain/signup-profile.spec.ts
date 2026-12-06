import { describe, expect, it } from 'vitest';
import { letterInfoSections } from './letter-profile-info';
import { activityLine, editableProfile, emptyProfile, introductionFacts, letterDetails, profileDisclosure, profileIssues, reorderProfilePhotos, type SignupProfile } from './signup-profile';

const complete: SignupProfile = {
  ...emptyProfile, photos: ['local-photo'], area: '서울 마포구', height: '170.5',
  activity: '학생', marriage: '결혼 경험 없음', smoking: '비흡연',
  drinking: '가끔 마셔요', relationshipPace: '사람에 따라 달라요',
  mbti: '모르겠어요', details: { major: { value: '디자인', visible: false } },
};

describe('홈 진입 전 프로필', () => {
  it('첫 편지에는 미저장 대표 사진과 직접 정한 소개용 이름만, 상호 공개 뒤에는 공개한 값만 투영한다', () => {
    const draft = {
      ...complete, photos: ['cover', 'second', 'third'], userName: '계정 표시명', email: 'private@example.org',
      religion: { visible: false, value: '비공개 종교' }, meetingAreas: ['비공개 만남 지역'],
      details: { school: { value: '비공개 학교', visible: false }, major: { value: '디자인', visible: true } },
    };
    const before = profileDisclosure(draft, 29);
    expect(before.firstLetter).toEqual({ name: '', photoUri: 'cover' });
    expect(before.sharedProfile).toMatchObject({ name: '', photoUri: 'cover', additionalPhotoUris: ['second', 'third'], age: 29,
      allowedConditions: ['전공 · 디자인', '170.5cm'], badges: [] });
    for (const hidden of [draft.userName, draft.email, draft.religion.value, draft.meetingAreas[0], draft.details.school.value, draft.mbti]) {
      expect(JSON.stringify(before)).not.toContain(hidden);
    }
    const reordered = profileDisclosure({ ...draft, introductionName: ' 봄날 ', photos: reorderProfilePhotos(draft.photos, 2, 0) }, 29);
    expect(reordered.firstLetter).toEqual({ name: '봄날', photoUri: 'third' });
    expect(reordered.sharedProfile.additionalPhotoUris).toEqual(['cover', 'second']);
    expect(draft.photos).toEqual(['cover', 'second', 'third']);
    expect(profileDisclosure(emptyProfile, 29).firstLetter).toEqual({ name: '', photoUri: null });
  });
  it('프로필 사진은 여섯 장까지 저장하고 놓은 위치를 기준으로 대표와 순서를 정한다', () => {
    const photos = ['a', 'b', 'c'];
    const six = [...photos, 'd', 'e', 'f'];
    expect(profileIssues({ ...complete, photos })).toEqual([]);
    expect(profileIssues({ ...complete, photos: six })).toEqual([]);
    expect(profileIssues({ ...complete, photos: [...six, 'g'] })).toEqual(['프로필 사진 수']);
    expect(reorderProfilePhotos(six, 5, 0)).toEqual(['f', 'a', 'b', 'c', 'd', 'e']);
    expect(reorderProfilePhotos(photos, 2, 0)).toEqual(['c', 'a', 'b']);
    expect(reorderProfilePhotos(photos, 1, 2)).toEqual(['a', 'c', 'b']);
    expect(reorderProfilePhotos(photos, 0, -1)).toBe(photos);
    expect(photos).toEqual(['a', 'b', 'c']);
  });
  it('필수 정보만 작성해도 저장할 수 있고 키와 사진은 필요하다', () => {
    expect(profileIssues(complete)).toEqual([]);
    expect(profileIssues({ ...complete, height: '', photos: [] })).toEqual(['대표 사진', '키(cm)']);
  });

  it('예전 서술 답은 분야 입력에 보존하며 활동을 정하면 다시 저장할 수 있다', () => {
    const draft = editableProfile({ ...complete, activity: '초등학생을 가르쳐요' });
    expect(draft.field).toBe('초등학생을 가르쳐요');
    expect(profileIssues(draft)).toEqual(['현재 활동']);
    const saved = { ...draft, activity: '직장인' };
    expect(profileIssues(saved)).toEqual([]);
    expect(activityLine(editableProfile(saved))).toBe('직장인 · 초등학생을 가르쳐요');
  });

  it('생활 정보에는 상대 선호와 계정 정보가 없다', () => {
    expect(introductionFacts({ ...complete, longDistance: '어려워요', email: 'me@example.org' }))
      .toEqual(['비흡연', '미혼', '음주 · 가끔 마셔요', '연애를 시작할 때 · 만나는 사람에 따라 달라요']);
    const draft = editableProfile(complete);
    expect(draft.marriage).toBe('미혼');
    expect(profileIssues(draft)).toEqual([]);
    expect(editableProfile(complete).relationshipPace).toBe('만나는 사람에 따라 달라요');
  });

  it('음주와 사귀기까지의 속도는 둘 다 직접 고르고 종교는 비워도 된다', () => {
    expect(profileIssues({ ...complete, drinking: '', relationshipPace: '' })).toEqual(['음주 습관', '연애를 시작할 때']);
    expect(profileIssues({ ...complete, religion: null })).toEqual([]);
  });

  it('기존 만남 의향만 있는 프로필은 사귀는 속도를 직접 고른 뒤 저장한다', () => {
    const { relationshipPace, ...oldFields } = complete;
    const legacy = { ...oldFields, relationshipGoal: '친구처럼 천천히 가까워지고 싶어요' };
    const draft = editableProfile({ ...emptyProfile, ...legacy });
    expect(profileIssues(draft)).toEqual(['연애를 시작할 때']);
    expect(introductionFacts(draft)).not.toContain(legacy.relationshipGoal);
    expect(profileIssues({ ...draft, relationshipPace })).toEqual([]);
  });

  it('미등록·무교나 종전 공개 설정과 관계없이 프로필 종교는 편지에서 제외한다', () => {
    expect(letterDetails({ ...complete, religion: null })).toEqual(['170.5cm']);
    expect(letterDetails({ ...complete, religion: { value: '무교', visible: false } })).toEqual(['170.5cm']);
    expect(letterDetails({ ...complete, religion: { value: '무교', visible: true } })).toEqual(['170.5cm']);
  });

  it('직접 정한 나이 범위는 양쪽 모두 성인이며 순서가 맞아야 한다', () => {
    const range = { ...complete, anyAge: false, minAge: '19', maxAge: '32' };
    expect(profileIssues(range)).toEqual([]);
    expect(profileIssues({ ...range, minAge: '18' })).toEqual(['상대 연령 범위']);
    expect(profileIssues({ ...range, minAge: '33' })).toEqual(['상대 연령 범위']);
  });

  it('MBTI는 모름을 허용하고 학력은 공백이 아닌 답 한 가지가 필요하다', () => {
    expect(profileIssues({ ...complete, mbti: '', details: { school: { value: ' ', visible: false } } })).toEqual(['MBTI', '학력']);
    expect(profileIssues({ ...complete, marriage: '이혼' })).toEqual(['자녀 여부']);
    expect(profileIssues({ ...complete, children: '있음' })).toEqual(['자녀 동거 여부', '직접 양육 여부']);
  });

  it('이메일과 MBTI는 입력해도 자동으로 편지에 실리지 않는다', () => {
    const profile = { ...complete, email: 'profile@example.org', mbti: 'INFP' };
    expect(profileIssues(profile)).toEqual([]);
    expect(letterDetails(profile)).toEqual(['170.5cm']);
    expect(profileIssues({ ...profile, email: 'invalid', mbti: 'XXXX' })).toEqual(['이메일', 'MBTI']);
  });

  it.each([[true, false], [false, true], [true, true], [false, false]])(
    '계약 연봉(%s)과 연간 소득(%s)은 공개를 고른 항목만 기본 정보에 표시한다', (salaryVisible, incomeVisible) => {
      const details = {
        salary: { value: '5천만~6천만 원 (2026년 계약)', visible: salaryVisible },
        annualIncome: { value: '2025년, 6천만~7천만 원', visible: incomeVisible },
      };
      const allowedConditions = letterDetails({ ...emptyProfile, details }, 'labeled');
      const sections = letterInfoSections({ area: '', practical: [], allowedConditions });
      const rows = [
        ...(salaryVisible ? [{ label: '계약 연봉', value: details.salary.value }] : []),
        ...(incomeVisible ? [{ label: '연간 소득', value: details.annualIncome.value }] : []),
      ];
      expect(sections).toEqual(rows.length ? [{ title: '기본 정보', rows }] : []);
    },
  );

  it('학력 구분도 세부 항목처럼 공개를 고른 것만 담긴다 (운영자 결정 2026-12-06)', () => {
    const profile = { ...complete, details: {
      educationLevel: { value: '대학원', visible: false },
      school: { value: '예시 학교', visible: false }, major: { value: '디자인', visible: true },
    } };
    expect(profileIssues(profile)).toEqual([]);
    expect(letterDetails(profile)).toEqual(['전공 · 디자인', '170.5cm']);
    const shown = { ...profile, details: { ...profile.details, educationLevel: { value: '대학원', visible: true } } };
    expect(letterDetails(shown)).toEqual(['학력 구분 · 대학원', '전공 · 디자인', '170.5cm']);
  });

  it('정치 성향은 등록과 편지 공개를 모두 선택한 경우에만 담긴다', () => {
    const value = '직접 작성한 설명';
    expect(letterDetails({ ...complete, politicalView: { value, visible: false } })).not.toContain('정치 성향 · ' + value);
    expect(letterDetails({ ...complete, politicalView: { value, visible: true } })).toContain('정치 성향 · ' + value);
    expect(letterDetails({ ...complete, politicalView: null })).toEqual(['170.5cm']);
  });

  it('키는 모든 프로필에 표시하고 추가 정보는 공개한 항목만 담는다', () => {
    const profile = {
      ...complete, details: { company: { value: '회사', visible: false } },
      activities: [{ value: '작곡', visible: true }], hobbies: ['독서'], hobbyNote: '여행 에세이',
    };
    const legacy = { ...profile, showHeight: false };
    expect(letterDetails(legacy)).toEqual(['170.5cm', '작곡']);
  });

  it('이전 혼인 상태는 다시 선택하고 학력 구분만 골라도 저장할 수 있다', () => {
    const draft = editableProfile({ ...complete, marriage: '현재 혼인 중', details: { educationLevel: { value: '대학교', visible: false } } });
    expect(draft.marriage).toBe('');
    expect(profileIssues(draft)).toEqual(['혼인 상태']);
    expect(letterDetails(draft)).toEqual(['170.5cm']);
  });
});
