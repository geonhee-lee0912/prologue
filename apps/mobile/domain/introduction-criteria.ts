import { POLICY } from '@prologue/shared/policy';
import { emptyProfile, type SignupProfile } from './signup-profile';
import { localDateKey } from './time';
import { ignoreCapCut } from './ticket-wallet';
import type { Connection, GalpiMessage, Letter } from './types';

export type IntroductionCriteria = Pick<SignupProfile, 'meetingAreas' | 'longDistance' | 'targetGender' | 'anyAge' | 'minAge' | 'maxAge'>;
export type IntroductionRequest = { id: string; requestedAt: number; kind: 'first' | 'next' };

export function criteriaFrom(p: IntroductionCriteria): IntroductionCriteria {
  return { meetingAreas: [...new Set(p.meetingAreas.map(a => a.trim()).filter(Boolean))],
    longDistance: p.longDistance, targetGender: p.targetGender, anyAge: p.anyAge,
    minAge: p.anyAge ? '' : p.minAge.trim(), maxAge: p.anyAge ? '' : p.maxAge.trim() };
}

export function savedCriteria(state: {
  introductionCriteria: IntroductionCriteria | null;
  signupProfile: SignupProfile | null;
  galpiMessages: GalpiMessage[];
}): IntroductionCriteria {
  if (state.introductionCriteria) return state.introductionCriteria;
  const original = criteriaFrom(state.signupProfile ?? emptyProfile);
  const confirmed = state.galpiMessages.filter(m => m.kind === 'meetingAreaCheck' && m.confirmed).at(-1);
  return confirmed?.kind === 'meetingAreaCheck' && !original.meetingAreas.length
    ? { ...original, meetingAreas: confirmed.areas } : original;
}

/** 이번 주 월요일 0시 (기기 시간대) */
function weekStart(now: Date): number {
  const start = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  start.setDate(start.getDate() - ((start.getDay() + 6) % 7));
  return start.getTime();
}

/**
 * 오늘 더 받을 수 있는 편지 수 — 하루 상한과 주 상한 중 작은 쪽 (컨셉 v2 3.2). 편지 한 통은 후보 수와 관계없이 한 통이다.
 * 무시를 반복했으면 구독은 주 상한이 줄고(4.3), 무료는 직전 14일 안에 받은 편지가 있으면 받지 않는다 —
 * 무료 주 상한이 1통이라 깎으면 소개 배제가 된다 (2026-12-13 갈피 대화 에이전트 설계 2장)
 */
export function remainingIntroductions(letters: Letter[], now: Date, member: boolean, rooms: Connection[] = []): number {
  const today = localDateKey(now);
  const fromWeek = weekStart(now);
  const sentToday = letters.filter(letter => localDateKey(new Date(letter.sentAt)) === today).length;
  const sentThisWeek = letters.filter(letter => Date.parse(letter.sentAt) >= fromWeek).length;
  const { dailyCap, weeklyCapByPlan } = POLICY.introduction;
  const cut = ignoreCapCut(rooms, now);
  if (cut && !member) {
    const since = +now - POLICY.conduct.freeIgnoreIntervalDays * 86_400_000;
    if (letters.some(letter => Date.parse(letter.sentAt) > since)) return 0;
  }
  const weeklyCap = weeklyCapByPlan[member ? 'member' : 'free'] - (cut && member ? cut.cut : 0);
  return Math.max(0, Math.min(dailyCap - sentToday, weeklyCap - sentThisWeek));
}
