import {
  decodeChoice, emptyProfile, encodeChoice, isProfileItemKey,
  type Detail, type DetailKey, type ProfileItemKey, type SignupProfile,
} from '@prologue/shared';

/**
 * 기본 프로필 ↔ 기준 칸·사실 칸 (가입 연결 설계 2026-12-19 5.1~5.3)
 * 선택지 항목은 공유 목록의 코드로, 글 항목은 글 그대로, 묶음 항목은 JSON 글로 저장한다.
 */
type Gender = 'male' | 'female' | 'other';

export interface StoredFact { key: ProfileItemKey; value: string; letterAllowed: boolean | null }
export interface Criteria {
  targetGender: Gender;
  targetAgeMin: number | null;
  targetAgeMax: number | null;
  region1: string;
  meetingAreas: string[];
  longDistance: string | null;
}
export interface StoredProfile { criteria: Criteria; facts: StoredFact[]; displayName: string | null }

/** 화면의 세부 항목 → 사실 칸 키 */
const DETAIL_KEYS: Record<DetailKey, ProfileItemKey> = {
  body: 'body', company: 'company', position: 'position', educationLevel: 'education_level', school: 'school',
  major: 'major', degree: 'degree', enrollment: 'enrollment', salary: 'income_band', annualIncome: 'annual_income',
  household: 'household', housing: 'housing', strength: 'strength',
};
const CHOICE_FIELDS = {
  activity: 'activity', marriage: 'marriage', children: 'children', livesWithChildren: 'lives_with_children',
  raisesChildren: 'raises_children', smoking: 'smoking', drinking: 'drinking', relationshipPace: 'relationship_pace', mbti: 'mbti',
} as const satisfies Partial<Record<keyof SignupProfile, ProfileItemKey>>;
const TEXT_FIELDS = { area: 'area', height: 'height', field: 'field', selfIntroduction: 'self_introduction', email: 'email' } as const;

/** 프로필 저장이 쓰는 칸 — 이 밖의 칸(결혼 의향 등)은 프로필 저장이 건드리지 않는다 */
export const FORM_FACT_KEYS: readonly ProfileItemKey[] = [
  ...Object.values(TEXT_FIELDS), ...Object.values(CHOICE_FIELDS), ...Object.values(DETAIL_KEYS),
  'hobbies', 'activities', 'religion', 'political_view',
];

const GENDER_LABEL: Record<'male' | 'female', string> = { male: '남성', female: '여성' };
const opposite = (g: Gender): Gender => (g === 'male' ? 'female' : 'male');

/** 선택지 항목은 코드가 없으면 저장하지 않는다(모르는 값을 글로 남기지 않는다) */
const encode = (key: ProfileItemKey, label: string) => (label.trim() ? encodeChoice(key, label) : null);

type CriteriaFields = Pick<SignupProfile, 'area' | 'targetGender' | 'anyAge' | 'minAge' | 'maxAge' | 'meetingAreas' | 'longDistance'>;

/** 기준 칸 — 상대 성별을 비우면 반대 성별, 연령 무관·빈 범위는 null */
export function toCriteria(p: CriteriaFields, gender: Gender): Criteria {
  const any = p.anyAge || (!p.minAge && !p.maxAge);
  const target = (Object.entries(GENDER_LABEL).find(([, label]) => label === p.targetGender)?.[0] as Gender | undefined) ?? opposite(gender);
  return {
    targetGender: target,
    targetAgeMin: any ? null : Number(p.minAge),
    targetAgeMax: any ? null : Number(p.maxAge),
    region1: p.area.trim(),
    meetingAreas: [...new Set(p.meetingAreas.map((a) => a.trim()).filter(Boolean))],
    longDistance: p.longDistance.trim() || null,
  };
}

export function toStored(p: SignupProfile, gender: Gender): StoredProfile {
  const facts: StoredFact[] = [];
  const put = (key: ProfileItemKey, value: string | null | undefined, letterAllowed: boolean | null = null) => {
    if (value?.trim()) facts.push({ key, value: value.trim(), letterAllowed });
  };
  for (const [field, key] of Object.entries(TEXT_FIELDS)) put(key, p[field as keyof typeof TEXT_FIELDS]);
  for (const [field, key] of Object.entries(CHOICE_FIELDS)) put(key, encode(key, p[field as keyof typeof CHOICE_FIELDS] ?? ''));
  for (const [field, key] of Object.entries(DETAIL_KEYS) as [DetailKey, ProfileItemKey][]) {
    const detail = p.details[field];
    put(key, key === 'education_level' ? encode(key, detail?.value ?? '') : detail?.value, detail?.visible ?? false);
  }
  const hobbies = p.hobbies.map((h) => h.trim()).filter(Boolean);
  if (hobbies.length || p.hobbyNote.trim()) put('hobbies', JSON.stringify({ items: hobbies, note: p.hobbyNote.trim() }), p.showHobbies);
  const activities = p.activities.filter((a) => a.value.trim());
  if (activities.length) put('activities', JSON.stringify(activities.map((a) => ({ value: a.value.trim(), visible: a.visible }))));
  // 종교는 편지에 싣지 않는다 — 프로필 종교 동의 문안이 "소개 판단용"이다
  if (p.religion) put('religion', encode('religion', p.religion.value), false);
  if (p.politicalView) put('political_view', p.politicalView.value, p.politicalView.visible);

  return {
    criteria: toCriteria(p, gender),
    facts,
    displayName: p.introductionName?.trim() || null,
  };
}

export interface ReadFact { key: string; value: string | null; source: 'self' | 'galpi' | 'verified'; letterAllowed: boolean | null; heardValue?: string | null }
export interface ReadInput {
  user: Pick<Criteria, 'targetGender' | 'targetAgeMin' | 'targetAgeMax' | 'region1' | 'meetingAreas' | 'longDistance'>;
  facts: ReadFact[];
  photos: { id: string; url: string }[];
  displayName: string | null;
}

/** 본인이 적은(또는 인증한) 칸만 화면으로 돌려준다 — 갈피가 들은 값은 확인 전이라 넣지 않는다 */
export function fromStored(input: ReadInput): SignupProfile & { photoIds: string[] } {
  const own = new Map<ProfileItemKey, ReadFact>();
  for (const f of input.facts) if (f.source !== 'galpi' && f.value !== null && isProfileItemKey(f.key)) own.set(f.key, f);
  const text = (key: ProfileItemKey) => own.get(key)?.value ?? '';
  const choice = (key: ProfileItemKey) => { const v = own.get(key)?.value; return v ? decodeChoice(key, v) ?? '' : ''; };
  const json = <T>(key: ProfileItemKey, fallback: T): T => { try { return own.get(key) ? JSON.parse(own.get(key)!.value!) as T : fallback; } catch { return fallback; } };

  const details: Partial<Record<DetailKey, Detail>> = {};
  for (const [field, key] of Object.entries(DETAIL_KEYS) as [DetailKey, ProfileItemKey][]) {
    const f = own.get(key);
    if (f) details[field] = { value: key === 'education_level' ? choice(key) : f.value!, visible: f.letterAllowed === true };
  }
  const hobbies = json<{ items: string[]; note: string }>('hobbies', { items: [], note: '' });
  const religion = own.get('religion');
  const political = own.get('political_view');
  const { user } = input;

  return {
    ...emptyProfile,
    introductionName: input.displayName ?? undefined,
    photos: input.photos.map((p) => p.url),
    photoIds: input.photos.map((p) => p.id),
    ...Object.fromEntries(Object.entries(TEXT_FIELDS).map(([field, key]) => [field, text(key)])),
    ...Object.fromEntries(Object.entries(CHOICE_FIELDS).map(([field, key]) => [field, choice(key)])),
    details,
    hobbies: hobbies.items, hobbyNote: hobbies.note, showHobbies: own.get('hobbies')?.letterAllowed === true,
    activities: json<Detail[]>('activities', []),
    religion: religion ? { value: choice('religion'), visible: false } : null,
    politicalView: political ? { value: political.value!, visible: political.letterAllowed === true } : null,
    targetGender: user.targetGender === 'other' ? '' : GENDER_LABEL[user.targetGender],
    anyAge: false,
    minAge: user.targetAgeMin === null ? '' : String(user.targetAgeMin),
    maxAge: user.targetAgeMax === null ? '' : String(user.targetAgeMax),
    meetingAreas: user.meetingAreas,
    longDistance: user.longDistance ?? '',
  };
}
