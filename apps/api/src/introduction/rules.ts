import { POLICY } from '@prologue/shared';

/**
 * 소개 규칙 — 판단 없는 순수 함수 (소개 엔진과 편지 설계 4.1·4.2·4.3).
 * DB 를 읽어 Member·History 를 만드는 것은 IntroductionService 가 한다
 */

export interface Member {
  id: string;
  gender: 'male' | 'female';
  targetGender: 'male' | 'female';
  age: number;
  /** 둘 다 null = 상관없음. 한쪽만 있으면 그쪽만 본다 */
  targetAgeMin: number | null;
  targetAgeMax: number | null;
  meetingAreas: string[];
  plan: 'free' | 'member';
  /** 갈피가 소개 준비를 마친 때 */
  readyAt: Date;
  /** 받은 것으로 친 마지막 편지 (무시·노쇼·기다림 설계 6.1) */
  lastLetterAt: Date | null;
}

export interface History {
  /** 아직 답하지 않은 열린 편지가 있다 — 수락하고 상대를 기다리는 편지는 아니다 */
  unanswered: boolean;
  lettersToday: number;
  lettersThisWeek: number;
  /** 한 번이라도 소개된 상대 */
  pairedWith: Set<string>;
  /** 어느 쪽이 차단했든 */
  blockedWith: Set<string>;
}

/** slowedAt 은 답 없이 지나간 일이 거듭돼 편지가 준 사람만 — 그때의 지금 (무시·노쇼·기다림 설계 4.2) */
export function canReceive(m: Member, h: History, slowedAt?: Date): boolean {
  const { dailyCap, weeklyCapByPlan } = POLICY.introduction;
  if (h.unanswered || h.lettersToday >= dailyCap || h.lettersThisWeek >= weeklyCapByPlan[m.plan]) return false;
  if (!slowedAt) return true;
  const { ignoreWeeklyCapCut, freeIgnoreIntervalDays } = POLICY.conduct;
  if (m.plan === 'member') return h.lettersThisWeek < weeklyCapByPlan.member - ignoreWeeklyCapCut;
  return !m.lastLetterAt || slowedAt.getTime() - m.lastLetterAt.getTime() >= freeIgnoreIntervalDays * DAY_MS;
}

function inRange(age: number, min: number | null, max: number | null): boolean {
  return (min === null || age >= min) && (max === null || age <= max);
}

/** a 를 기준으로 본 b — 성별·나이 양방향, 만날 지역 겹침, 차단·이미 소개 없음 */
export function mutualFit(a: Member, b: Member, ha: History): boolean {
  if (a.id === b.id) return false;
  if (a.targetGender !== b.gender || b.targetGender !== a.gender) return false;
  if (!inRange(b.age, a.targetAgeMin, a.targetAgeMax) || !inRange(a.age, b.targetAgeMin, b.targetAgeMax)) return false;
  if (!a.meetingAreas.some((area) => b.meetingAreas.includes(area))) return false;
  return !ha.blockedWith.has(b.id) && !ha.pairedWith.has(b.id);
}

export function waitingSince(m: Member): Date {
  return m.lastLetterAt ?? m.readyAt;
}

/** 오래 기다린 순, 같으면 id 순 */
export function queueOrder(members: Member[]): Member[] {
  return [...members].sort((x, y) => waitingSince(x).getTime() - waitingSince(y).getTime() || (x.id < y.id ? -1 : x.id > y.id ? 1 : 0));
}

const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 나이 — 생년만 있어 한국 기준 올해 - 생년 (만 나이와 한 살 차이가 날 수 있다) */
export function ageAt(birthYear: number, now: Date): number {
  return new Date(now.getTime() + KST_OFFSET_MS).getUTCFullYear() - birthYear;
}
const DAY_MS = 24 * 60 * 60 * 1000;

/** 한국 자정 (UTC 시각으로) */
export function kstDayStart(now: Date): Date {
  const local = now.getTime() + KST_OFFSET_MS;
  return new Date(local - (local % DAY_MS) - KST_OFFSET_MS);
}

/** 한국 월요일 자정 */
export function kstWeekStart(now: Date): Date {
  const day = kstDayStart(now);
  const weekday = new Date(day.getTime() + KST_OFFSET_MS).getUTCDay(); // 0 일요일
  const sinceMonday = (weekday + 6) % 7;
  return new Date(day.getTime() - sinceMonday * DAY_MS);
}
