import { findForbidden, POLICY, type QuickReplyOption, scrubForStorage } from '@prologue/shared';
import type { ReadSchedule } from '../reply';
import { kstDateKey } from '../time';
import type { Move } from './move';

const DAY_MS = 86_400_000;
const WHAT_MAX_CHARS = 60;

/** 'YYYY-MM-DD' 를 그날 0시(UTC)로 — 없는 날(2월 30일)이면 null. DB 의 date 칸과 같은 모양이다 */
function toDay(key: string): Date | null {
  const day = new Date(`${key}T00:00:00Z`);
  return Number.isNaN(day.getTime()) || day.toISOString().slice(0, 10) !== key ? null : day;
}

/**
 * 모델이 읽은 일정 중 남길 것 (에이전트 설계 10.3).
 * from ≤ to, 오늘(한국 날짜)까지 걸쳐 있고 1년 안, 할 일은 1~60자. 민감한 일정은 버리고 연락처 등은 가린 글로 남긴다
 */
export function validSchedules(read: ReadSchedule[], now: Date): { what: string; dueFrom: Date; dueTo: Date }[] {
  const today = toDay(kstDateKey(now)) as Date;
  const last = new Date(today.getTime() + POLICY.galpi.agent.scheduleMaxDaysAhead * DAY_MS);
  const kept: { what: string; dueFrom: Date; dueTo: Date }[] = [];
  for (const item of read) {
    const dueFrom = toDay(item.from);
    const dueTo = toDay(item.to);
    if (!dueFrom || !dueTo || dueFrom > dueTo || dueTo < today || dueTo > last) continue;
    const what = item.what.normalize('NFC').trim();
    if (!what || [...what].length > WHAT_MAX_CHARS) continue;
    const scrubbed = scrubForStorage(what);
    if (scrubbed.categories.length > 0) continue;
    kept.push({ what: scrubbed.text, dueFrom, dueTo });
  }
  return kept;
}

/**
 * 모델이 낸 선택지 중 붙일 것 (에이전트 설계 8장). 이번 수가 choice 일 때만.
 * 2~4개, 각 1~20자(코드 포인트), 금지 표현·민감정보·중복 없이. 하나라도 어기면 null — 선택지 없이 말만 보낸다
 */
export function validChoice(options: string[] | null, move: Move): QuickReplyOption[] | null {
  const rule = POLICY.galpi.agent.choice;
  if (move !== 'choice' || !options || options.length < rule.min || options.length > rule.max) return null;
  const labels = options.map((o) => o.normalize('NFC').trim());
  const ok = labels.every(
    (label) =>
      label.length > 0 && [...label].length <= rule.maxChars && findForbidden(label).length === 0 && scrubForStorage(label).categories.length === 0,
  );
  if (!ok || new Set(labels).size !== labels.length) return null;
  return labels.map((label, i) => ({ key: `c${i + 1}`, label }));
}
