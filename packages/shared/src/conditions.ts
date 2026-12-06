/**
 * 조건 정보 세 겹 — 인증(갈피가 안다) · 필터(후보를 거른다) · 공개(소개받는 상대에게 보인다) (컨셉 v2 6장)
 * 첫 판은 재직·학력·소득 (운영자 선택 12-06). 인증할 수 없는 조건(키·체형·흡연·종교 등)은 필터 없이 선호로만 받는다.
 * 단계는 낮은 것부터 높은 순이다. 필터는 "이 단계 이상"으로 건다 (운영자 선택 "기준선 이상").
 */
export const CONDITIONS = {
  employment: { label: '재직', levels: ['재직 중'], filterFrom: 0 },
  education: { label: '학력', levels: ['고등학교 졸업', '전문대학 졸업', '대학교 졸업', '대학원 졸업'], filterFrom: 1 },
  income: { label: '연 소득', levels: ['3천만 원 미만', '3천만 원 이상', '5천만 원 이상', '7천만 원 이상', '1억 원 이상'], filterFrom: 1 },
} as const;

export type ConditionKind = keyof typeof CONDITIONS;
export const CONDITION_KINDS = Object.keys(CONDITIONS) as ConditionKind[];

/** 인증 결과. at 은 확인을 마친 때 — 상대에게는 연·월만 보인다 (컨셉 v2 5.6) */
export interface ConditionVerification { level: number; at: string }

export const isConditionLevel = (kind: ConditionKind, level: number) =>
  Number.isInteger(level) && level >= 0 && level < CONDITIONS[kind].levels.length;

/** 필터로 고를 수 있는 단계 (가장 낮은 단계는 거르는 의미가 없어 뺀다) */
export const filterLevels = (kind: ConditionKind) =>
  CONDITIONS[kind].levels.map((label, level) => ({ level, label })).slice(CONDITIONS[kind].filterFrom);

/** 필터는 내가 그 조건을 인증해야 걸 수 있다. 내 값이 기준 이상일 필요는 없다 */
export const canFilter = (mine: ConditionVerification | undefined) => !!mine;

/** 필터를 건 조건을 상대가 인증했고 기준 이상인가 — 인증하지 않은 사람은 후보가 아니다 */
export const meetsFilter = (theirs: ConditionVerification | undefined, filter: number) =>
  !!theirs && theirs.level >= filter;

/** "2026년 3월 인증" */
export function verifiedMonth(at: string) {
  const date = new Date(at);
  return `${date.getFullYear()}년 ${date.getMonth() + 1}월 인증`;
}

/** 공개를 고른 인증 조건이 편지에 담기는 한 줄 */
export const verifiedConditionLine = (kind: ConditionKind, v: ConditionVerification) =>
  `${CONDITIONS[kind].label} · ${CONDITIONS[kind].levels[v.level]} (${verifiedMonth(v.at)})`;

/** 상대가 인증했지만 공개하지 않은 조건이 내 필터에 맞을 때 편지에 숫자 없이 보이는 문장 */
export const FILTER_CONFIRMED_NOTE = '원하신 조건은 갈피가 확인했어요.';
/** 인증하기 전에 알리는 것 (컨셉 v2 6장 [고지는 제안]) */
export const FILTER_DISCLOSURE_NOTE = '공개하지 않아도, 누군가 이 조건을 걸면 맞는지 여부는 알려질 수 있어요.';
