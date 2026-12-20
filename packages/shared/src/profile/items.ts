import {
  activityOptions, childrenOptions, drinkingOptions, educationLevels, livesWithChildrenOptions, marriageOptions,
  mbtiOptions, raisesChildrenOptions, relationshipPaceOptions, religionOptions, smokingOptions, updatedPaceLabels,
} from './basic-profile';

/**
 * 프로필 항목 목록 — 서고의 사실 칸(profile_facts.key) 허용 목록이자 값 코드표
 * (가입 연결 설계 2026-12-19 5.2·5.3). 앱·서버·갈피 수집이 같은 목록을 쓴다.
 *
 * - practical: 편지에 늘 실린다(실용 정보) · optional: 본인이 공개를 켠 것만 · sensitive: 항목 동의 + 본인이 켠 것만
 * - condition: 조건 인증 결과(자리만) · private: 편지·상대·갈피 어디에도 가지 않는다
 * 선택지 항목은 코드로 저장한다. 흡연 코드는 갈피 버튼(no·sometimes·yes)과 같다.
 */
export type ProfileItemKind = 'practical' | 'optional' | 'sensitive' | 'condition' | 'private';
export interface ProfileItemOption { code: string; label: string; legacy?: readonly string[] }
export interface ProfileItem { kind: ProfileItemKind; options?: readonly ProfileItemOption[] }

const coded = (labels: readonly string[], codes: readonly string[], legacy: Record<string, readonly string[]> = {}): ProfileItemOption[] =>
  labels.map((label, i) => ({ code: codes[i], label, ...(legacy[codes[i]] ? { legacy: legacy[codes[i]] } : {}) }));

const paceLegacy = (label: string) => [...updatedPaceLabels].filter(([, now]) => now === label).map(([old]) => old);

export const PROFILE_ITEMS = {
  area: { kind: 'practical' },
  height: { kind: 'practical' },
  activity: { kind: 'practical', options: coded(activityOptions, ['employee', 'self_employed', 'freelancer', 'student', 'job_seeking', 'resting', 'other']) },
  field: { kind: 'practical' },
  marriage: { kind: 'practical', options: coded(marriageOptions, ['never', 'divorced', 'widowed'], { never: ['결혼 경험 없음'] }) },
  children: { kind: 'practical', options: coded(childrenOptions, ['yes', 'no']) },
  lives_with_children: { kind: 'practical', options: coded(livesWithChildrenOptions, ['together', 'apart']) },
  raises_children: { kind: 'practical', options: coded(raisesChildrenOptions, ['yes', 'no']) },
  smoking: { kind: 'practical', options: coded(smokingOptions, ['no', 'sometimes', 'yes'], {
    no: ['안 피워요'], sometimes: ['가끔 피워요'], yes: ['피워요'],
  }) },
  drinking: { kind: 'practical', options: coded(drinkingOptions, ['none', 'special', 'sometimes', 'often'], {
    none: ['마시지 않아요'], sometimes: ['가끔 마셔요', '주 1~2회', '가끔 한잔하는 걸 좋아해요'], often: ['주 3회 이상', '평소에도 즐겨 마셔요'],
  }) },
  relationship_pace: { kind: 'practical', options: coded(relationshipPaceOptions, ['early', 'slow', 'depends'], {
    early: paceLegacy(relationshipPaceOptions[0]), slow: paceLegacy(relationshipPaceOptions[1]), depends: paceLegacy(relationshipPaceOptions[2]),
  }) },
  mbti: { kind: 'practical', options: coded(mbtiOptions, mbtiOptions.map(v => (v === '모르겠어요' ? 'unknown' : v.toLowerCase()))) },
  self_introduction: { kind: 'practical' },
  marriage_intent: { kind: 'practical' },
  children_intent: { kind: 'practical' },
  body: { kind: 'optional' },
  company: { kind: 'optional' },
  position: { kind: 'optional' },
  education_level: { kind: 'optional', options: coded(educationLevels, ['high_school', 'college', 'university', 'graduate', 'other']) },
  school: { kind: 'optional' },
  major: { kind: 'optional' },
  degree: { kind: 'optional' },
  enrollment: { kind: 'optional' },
  income_band: { kind: 'optional' },
  annual_income: { kind: 'optional' },
  household: { kind: 'optional' },
  housing: { kind: 'optional' },
  strength: { kind: 'optional' },
  hobbies: { kind: 'optional' },
  activities: { kind: 'optional' },
  religion: { kind: 'sensitive', options: coded(religionOptions, ['none', 'protestant', 'catholic', 'buddhist', 'other']) },
  political_view: { kind: 'sensitive' },
  employment: { kind: 'condition' },
  income: { kind: 'condition' },
  email: { kind: 'private' },
} as const satisfies Record<string, ProfileItem>;

export type ProfileItemKey = keyof typeof PROFILE_ITEMS;

export const isProfileItemKey = (key: string): key is ProfileItemKey => Object.hasOwn(PROFILE_ITEMS, key);

const optionsOf = (key: ProfileItemKey): readonly ProfileItemOption[] => (PROFILE_ITEMS[key] as ProfileItem).options ?? [];

/** 화면 라벨(옛 라벨·갈피 버튼 라벨 포함) → 저장 코드. 선택지가 없는 항목이나 모르는 라벨은 null */
export function encodeChoice(key: ProfileItemKey, label: string): string | null {
  const option = optionsOf(key).find(o => o.label === label || o.legacy?.includes(label));
  return option?.code ?? null;
}

/** 저장 코드 → 지금 화면 라벨 */
export function decodeChoice(key: ProfileItemKey, code: string): string | null {
  return optionsOf(key).find(o => o.code === code)?.label ?? null;
}
