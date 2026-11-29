import { activityOptions, detailLabels, marriageOptions, smokingOptions } from './signup-profile';
import type { LetterProfile } from './types';

const sections = [
  { title: '기본 정보', labels: ['주 생활권', '키', '하는 일', '회사명', '직급', '계약 연봉', '연간 소득', '학력', '학교명', '전공', '학위', '재학·졸업 상태'] },
  { title: '생활과 취향', labels: ['취미', '추가 활동', '흡연', '음주', '반려동물', '체형', '현재 생활 형태', '주거 보유·계약 형태'] },
  { title: '연애와 가족', labels: ['연애를 시작할 때', '결혼 의향', '혼인 상태', '자녀 여부', '자녀 동거', '직접 양육'] },
];

const displayLabels = new Map<string, string>([
  [detailLabels.educationLevel, '학력'],
  [detailLabels.salary, '계약 연봉'],
  [detailLabels.annualIncome, '연간 소득'],
]);

function readFact(text: string): [string, string] {
  const [label, ...rest] = text.split(' · ');
  if (activityOptions.includes(label)) return ['하는 일', text];
  if (rest.length) return [displayLabels.get(label) ?? label, rest.join(' · ')];
  if (smokingOptions.includes(text)) return ['흡연', text];
  if (marriageOptions.includes(text) || text === '결혼 경험 없음') return ['혼인 상태', text === '결혼 경험 없음' ? '미혼' : text];
  if (/^\d+(?:\.\d+)?\s*cm$/i.test(text)) return ['키', text.replace(/\s*cm$/i, ' cm')];
  if (text.startsWith('결혼 생각 ')) return ['결혼 의향', text];
  if (text === '자녀 있음' || text === '자녀 없음') return ['자녀 여부', text.slice(3)];
  return ['추가 정보', text];
}

/** 입력 원본을 읽지 않고, 이 상대에게 공개된 편지 정보만 목록으로 배치한다. */
export function letterInfoSections(profile: Pick<LetterProfile, 'area' | 'practical' | 'allowedConditions'>) {
  const fields = new Map<string, string[]>();
  if (profile.area.trim()) fields.set('주 생활권', [profile.area.trim()]);
  for (const text of [...profile.practical, ...profile.allowedConditions]) {
    if (!text.trim()) continue;
    const [label, value] = readFact(text.trim());
    const values = fields.get(label) ?? [];
    if (!values.includes(value)) fields.set(label, [...values, value]);
  }
  const grouped = [...sections, { title: '더 알아보기', labels: [...fields.keys()].filter(label =>
    !sections.some(section => section.labels.includes(label))) }];
  return grouped.map(({ title, labels }) => ({
    title,
    rows: labels.filter(label => fields.has(label)).map(label => ({ label, value: fields.get(label)!.join(' · ') })),
  })).filter(section => section.rows.length > 0);
}
