/**
 * 기본 프로필 — 앱의 작성 화면과 서버의 저장이 같이 쓰는 모양과 필수 항목 검사
 * (가입 연결 설계 2026-12-19 6.4: 앱과 서버가 같은 검사로 가입 완료를 판정한다)
 */

export const marriageOptions = ['미혼', '이혼', '사별'];

export function marriageLabel(value: string) {
  return value === '결혼 경험 없음' ? '미혼' : value;
}
export const smokingOptions = ['비흡연', '가끔 흡연', '흡연'];
export const drinkingOptions = ['술은 마시지 않아요', '특별한 날에만 마셔요', '가끔 마시는 편이에요', '자주 마시는 편이에요'];
/** 연애를 시작할 때 — 옛 라벨 → 지금 라벨 */
export const updatedPaceLabels = new Map([
  ['마음이 통하면 일찍 사귀는 게 편해요', '마음이 통하면 연인으로 금세 가까워지는 편이에요'],
  ['호감이 있어도 여러 번 만나보고 사귀고 싶어요', '천천히 서로를 알아가며 연인이 되는 게 편해요'],
  ['사람에 따라 달라요', '만나는 사람에 따라 달라요'],
]);
export const relationshipPaceOptions = Array.from(updatedPaceLabels.values());
export function paceLabel(value: string) {
  return updatedPaceLabels.get(value) ?? (relationshipPaceOptions.includes(value) ? value : '');
}
export const previousDrinkingOptions = ['가끔 마셔요', '주 1~2회', '주 3회 이상', '마시지 않아요', '가끔 한잔하는 걸 좋아해요', '평소에도 즐겨 마셔요'];

function profileOptions(options: string[], previous: string[], value: string) {
  return previous.includes(value) ? [...options, value] : options;
}
export const drinkingChoices = (value: string) => profileOptions(drinkingOptions, previousDrinkingOptions, value);
export const religionOptions = ['무교', '개신교', '천주교', '불교', '그 밖의 종교'];
export const activityOptions = ['직장인', '자영업', '프리랜서', '학생', '구직 중', '휴식 중', '기타'];
export const childrenOptions = ['있음', '없음'];
export const livesWithChildrenOptions = ['함께 살아요', '따로 살아요'];
export const raisesChildrenOptions = ['직접 양육해요', '직접 양육하지 않아요'];
/** 대표 1장은 필수, 나머지는 원하는 만큼 (운영자 결정 2026-12-06, 이전 3장) */
export const profilePhotoLimit = 6;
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
  /** 직접 고른 소개용 이름. 본인 인증이나 계정에서 가져오지 않는다. */
  introductionName?: string;
  selfIntroduction?: string;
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
  relationshipPace: string;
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
  photos: [], selfIntroduction: '', area: '', email: '', mbti: '', politicalView: null, height: '', activity: '', field: '', marriage: '',
  smoking: '', drinking: '', relationshipPace: '', religion: null, hobbies: [], hobbyNote: '', showHobbies: false, children: '',
  livesWithChildren: '', raisesChildren: '', meetingAreas: [], longDistance: '',
  activities: [], details: {}, targetGender: '', anyAge: false, minAge: '', maxAge: '',
};

function adultAge(value: string) {
  return /^\d{2,3}$/.test(value) && Number(value) >= 19;
}

export function validAgeRange(p: Pick<SignupProfile, 'anyAge' | 'minAge' | 'maxAge'>) {
  return p.anyAge || (!p.minAge && !p.maxAge) || (adultAge(p.minAge) && adultAge(p.maxAge) && Number(p.minAge) <= Number(p.maxAge));
}

export const introductionLimit = 300;

export function profileIssues(p: SignupProfile): string[] {
  const issues: string[] = [];
  if ((p.selfIntroduction?.length ?? 0) > introductionLimit) issues.push('내 소개');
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
  if (!paceLabel(p.relationshipPace)) issues.push('연애를 시작할 때');
  const marriage = marriageLabel(p.marriage);
  if (!marriageOptions.includes(marriage)) issues.push('혼인 상태');
  if (marriage && marriage !== '미혼' && !p.children) issues.push('자녀 여부');
  if (p.children === '있음' && !p.livesWithChildren) issues.push('자녀 동거 여부');
  if (p.children === '있음' && !p.raisesChildren) issues.push('직접 양육 여부');
  if (!validAgeRange(p)) issues.push('상대 연령 범위');
  return issues;
}

export const isBasicProfileComplete = (p: SignupProfile) => profileIssues(p).length === 0;
