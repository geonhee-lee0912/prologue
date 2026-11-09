export const marriageOptions = ['결혼 경험 없음', '이혼', '사별'];
export const smokingOptions = ['비흡연', '가끔 흡연', '흡연'];
export const drinkingOptions = ['마시지 않아요', '특별한 날에만 마셔요', '가끔 한잔하는 걸 좋아해요', '평소에도 즐겨 마셔요'];
export const relationshipOptions = [
  '가볍게 데이트하고 싶어요', '친구처럼 천천히 가까워지고 싶어요', '설레는 연애를 시작하고 싶어요',
  '오래 함께할 연인을 만나고 싶어요', '편하게 만나며 알아가고 싶어요', '아직 정하지 않았어요',
];
const previousDrinkingOptions = ['가끔 마셔요', '주 1~2회', '주 3회 이상'];
const previousRelationshipOptions = ['연인으로 발전할 만남을 원해요'];

function profileOptions(options: string[], previous: string[], value: string) {
  return previous.includes(value) ? [...options, value] : options;
}
export const drinkingChoices = (value: string) => profileOptions(drinkingOptions, previousDrinkingOptions, value);
export const relationshipChoices = (value: string) => profileOptions(relationshipOptions, previousRelationshipOptions, value);
export const religionOptions = ['무교', '개신교', '천주교', '불교', '그 밖의 종교'];
export const activityOptions = ['직장인', '자영업', '프리랜서', '학생', '구직 중', '휴식 중', '기타'];
export const profilePhotoLimit = 3;

export function reorderProfilePhotos(photos: string[], from: number, to: number) {
  if (from < 0 || to < 0 || from >= photos.length || to >= photos.length || from === to) return photos;
  const ordered = [...photos];
  ordered.splice(to, 0, ...ordered.splice(from, 1));
  return ordered;
}
export const mbtiOptions = [
  'ISTJ', 'ISFJ', 'INFJ', 'INTJ', 'ISTP', 'ISFP', 'INFP', 'INTP',
  'ESTP', 'ESFP', 'ENFP', 'ENTP', 'ESTJ', 'ESFJ', 'ENFJ', 'ENTJ', '모르겠어요',
];
export const educationLevels = ['고등학교 이하', '전문대학', '대학교', '대학원', '기타'];
export const educationKeys = ['educationLevel', 'school', 'major', 'degree', 'enrollment'] as const;
export const detailLabels = {
  body: '체형', company: '회사명', position: '직급', educationLevel: '학력 구분', school: '학교명', major: '전공',
  degree: '학위', enrollment: '재학·졸업 상태', salary: '계약 연봉 구간', annualIncome: '실제 연간 소득 구간·해당 연도',
  household: '현재 생활 형태', housing: '주거 보유·계약 형태', strength: '강점·경험',
} as const;
export type DetailKey = keyof typeof detailLabels;
export type Detail = { value: string; visible: boolean };

export interface SignupProfile {
  photos: string[];
  area: string;
  email: string;
  mbti: string;
  politicalView: Detail | null;
  height: string;
  activity: string;
  field?: string;
  marriage: string;
  smoking: string;
  drinking: string;
  relationshipGoal: string;
  religion: Detail | null;
  hobbies: string[];
  hobbyNote: string;
  showHobbies: boolean;
  children: string;
  livesWithChildren: string;
  raisesChildren: string;
  meetingAreas: string[];
  longDistance: string;
  activities: Detail[];
  details: Partial<Record<DetailKey, Detail>>;
  targetGender: string;
  anyAge: boolean;
  minAge: string;
  maxAge: string;
}

export const emptyProfile: SignupProfile = {
  photos: [], area: '', email: '', mbti: '', politicalView: null, height: '', activity: '', field: '', marriage: '',
  smoking: '', drinking: '', relationshipGoal: '', religion: null, hobbies: [], hobbyNote: '', showHobbies: false, children: '',
  livesWithChildren: '', raisesChildren: '', meetingAreas: [], longDistance: '',
  activities: [], details: {}, targetGender: '', anyAge: false, minAge: '', maxAge: '',
};

export function activityLine(p: SignupProfile) {
  return [p.activity.trim(), p.field?.trim()].filter(Boolean).join(' · ');
}

export function editableProfile(saved?: SignupProfile | null): SignupProfile {
  const profile = { ...emptyProfile, ...saved };
  if (!marriageOptions.includes(profile.marriage)) profile.marriage = '';
  if (profile.activity && !activityOptions.includes(profile.activity)) {
    return { ...profile, activity: '', field: activityLine(profile) };
  }
  return profile;
}

export function introductionFacts(p: SignupProfile) {
  return [p.smoking, p.marriage, p.children && '자녀 ' + p.children,
    p.children === '있음' && p.livesWithChildren && '자녀 동거 · ' + p.livesWithChildren,
    p.children === '있음' && p.raisesChildren && '직접 양육 · ' + p.raisesChildren,
    p.drinking && '음주 · ' + p.drinking, p.relationshipGoal].filter((v): v is string => !!v);
}

function adultAge(value: string) {
  return /^\d{2,3}$/.test(value) && Number(value) >= 19;
}

export function profileIssues(p: SignupProfile): string[] {
  const issues: string[] = [];
  if (!p.photos.length) issues.push('대표 사진');
  if (p.photos.length > profilePhotoLimit) issues.push('프로필 사진 수');
  if (!p.area.trim()) issues.push('주 생활권');
  if (p.email?.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(p.email.trim())) issues.push('이메일');
  if (!mbtiOptions.includes(p.mbti)) issues.push('MBTI');
  if (!educationKeys.some(key => p.details[key]?.value.trim())) issues.push('학력');
  if (!/^\d{1,3}(\.\d)?$/.test(p.height) || Number(p.height) <= 0) issues.push('키(cm)');
  if (!activityOptions.includes(p.activity)) issues.push('현재 활동');
  if (!p.smoking) issues.push('흡연 여부');
  if (!drinkingChoices(p.drinking).includes(p.drinking)) issues.push('음주 습관');
  if (!relationshipChoices(p.relationshipGoal).includes(p.relationshipGoal)) issues.push('원하는 만남');
  if (!marriageOptions.includes(p.marriage)) issues.push('혼인 상태');
  if (p.marriage && p.marriage !== '결혼 경험 없음' && !p.children) issues.push('자녀 여부');
  if (p.children === '있음' && !p.livesWithChildren) issues.push('자녀 동거 여부');
  if (p.children === '있음' && !p.raisesChildren) issues.push('직접 양육 여부');
  if (!p.anyAge && (p.minAge || p.maxAge) && !(adultAge(p.minAge) && adultAge(p.maxAge) && Number(p.minAge) <= Number(p.maxAge))) issues.push('상대 연령 범위');
  return issues;
}

export function letterDetails(p: SignupProfile): string[] {
  const details = (Object.keys(detailLabels) as DetailKey[]).flatMap(key => {
    const item = p.details[key];
    const value = item?.value.trim();
    return value && (key === 'educationLevel' || item?.visible) ? [detailLabels[key] + ' · ' + value] : [];
  });
  if (p.height.trim()) details.push(p.height.trim() + 'cm');
  if (p.religion?.visible && religionOptions.includes(p.religion.value)) details.push('종교 · ' + p.religion.value);
  if (p.politicalView?.visible && p.politicalView.value.trim()) {
    details.push('정치 성향 · ' + p.politicalView.value.trim());
  }
  if (p.showHobbies) details.push(...p.hobbies, p.hobbyNote.trim());
  return [...details, ...p.activities.filter(item => item.visible).map(item => item.value.trim())].filter(Boolean);
}
