import { emptyProfile } from '@prologue/shared';

/**
 * 앱이 보낸 기본 프로필의 모양 검사 — 틀린 타입이 .trim()·.map() 에서 500 으로 깨지지 않게, 값이 끝없이 길지 않게.
 * 빠진 칸은 괜찮다(서버가 빈 값으로 채운다). 문제가 있으면 첫 칸 이름을, 없으면 null 을 돌려준다.
 */
const TEXT_MAX = 200;
const LONG_TEXT = new Set(['selfIntroduction', 'hobbyNote']);
const LONG_MAX = 1000;
const LIST_MAX = 20;

const isText = (v: unknown, max = TEXT_MAX) => typeof v === 'string' && v.length <= max;
const isDetail = (v: unknown) =>
  typeof v === 'object' && v !== null && isText((v as { value?: unknown }).value) && typeof (v as { visible?: unknown }).visible === 'boolean';

export function profileShapeIssue(profile: Record<string, unknown>): string | null {
  // 소개용 이름은 선택 칸이라 빈 프로필 표에 없다 — 따로 본다
  if (profile.introductionName !== undefined && !isText(profile.introductionName)) return 'introductionName';
  for (const [key, expected] of Object.entries(emptyProfile)) {
    if (key === 'photos') continue;
    const v = profile[key];
    if (v === undefined) continue;
    let ok: boolean;
    if (typeof expected === 'string') ok = isText(v, LONG_TEXT.has(key) ? LONG_MAX : TEXT_MAX);
    else if (typeof expected === 'boolean') ok = typeof v === 'boolean';
    else if (expected === null) ok = v === null || isDetail(v);
    else if (Array.isArray(expected)) {
      ok = Array.isArray(v) && v.length <= LIST_MAX && v.every((item) => (key === 'activities' ? isDetail(item) : isText(item)));
    } else {
      // details
      ok = typeof v === 'object' && v !== null && !Array.isArray(v) && Object.values(v).every(isDetail);
    }
    if (!ok) return key;
  }
  return null;
}
