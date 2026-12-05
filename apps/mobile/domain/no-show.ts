/**
 * 노쇼 — 컨셉 v2 4.4
 *
 * 만남 뒤 갈피의 물음에 "상대가 나오지 않았어요"라고 답하면 센다(따로 신고 화면은 없다).
 * 한쪽 말만으로 판정하므로 180일 안에 서로 다른 상대 2명이 알렸을 때만 30일 소개를 멈춘다.
 * 멈추기 전에 본인에게 알리고 3일 안에 사정을 말할 수 있게 한다. 소명은 사람이 본다.
 * 알리는 선: 이야기가 있었다는 사실과 멈춤 예정만. 누가·언제·몇 번인지는 알리지 않는다 (AGENTS.md 10.2 예외).
 */
import { POLICY } from '@prologue/shared/policy';
import type { AppState } from './types';

const DAY = 86_400_000;

export type NoShowStatus =
  | { kind: 'none' }
  /** 알림을 받고 소명할 수 있는 기간. 소개는 아직 이어진다 */
  | { kind: 'notice'; triggeredAt: number; pauseFrom: number; appealRejected?: boolean }
  /** 소명을 보냈고 사람이 읽는 중. 결과가 나올 때까지 멈추지 않는다 */
  | { kind: 'reviewing'; triggeredAt: number }
  | { kind: 'paused'; triggeredAt: number; until: number };

/** 서로 다른 상대가 정해진 기간 안에 알린 시각들. 한 번 판정에 쓴 이야기는 다음 판정에 다시 쓰지 않는다 */
export function noShowTriggers(reports: AppState['noShowReports']): number[] {
  const { noShowWindowDays, noShowDistinctPartners } = POLICY.conduct;
  const sorted = [...reports].map(r => ({ partner: r.partnerId, at: Date.parse(r.at) })).sort((a, b) => a.at - b.at);
  const triggers: number[] = [];
  let from = 0;
  for (let i = 0; i < sorted.length; i += 1) {
    const at = sorted[i].at;
    const partners = new Set(sorted.slice(from, i + 1).filter(r => r.at > at - noShowWindowDays * DAY).map(r => r.partner));
    if (partners.size >= noShowDistinctPartners) {
      triggers.push(at);
      from = i + 1;
    }
  }
  return triggers;
}

/** 가장 최근 판정과 멈춤 시작 시각. 소명을 받아들였으면 없고, 읽는 중이면 시작이 정해지지 않았다 */
function latestTrigger(state: Pick<AppState, 'noShowReports' | 'noShowAppeal'>, now: Date) {
  const triggeredAt = noShowTriggers(state.noShowReports.filter(r => Date.parse(r.at) <= +now)).at(-1);
  if (triggeredAt === undefined) return null;
  const appeal = state.noShowAppeal?.triggeredAt === triggeredAt ? state.noShowAppeal : null;
  if (appeal?.status === 'accepted') return null;
  const pauseFrom = triggeredAt + POLICY.conduct.noShowAppealDays * DAY;
  const start = appeal?.status === 'reviewing' ? null
    : appeal?.status === 'rejected' ? Math.max(pauseFrom, Date.parse(appeal.decidedAt ?? appeal.at)) : pauseFrom;
  return { triggeredAt, start, rejected: appeal?.status === 'rejected' };
}

export function noShowStatus(state: Pick<AppState, 'noShowReports' | 'noShowAppeal'>, now: Date): NoShowStatus {
  const latest = latestTrigger(state, now);
  if (!latest) return { kind: 'none' };
  const { triggeredAt, start } = latest;
  if (start === null) return { kind: 'reviewing', triggeredAt };
  if (+now < start) return { kind: 'notice', triggeredAt, pauseFrom: start, ...(latest.rejected ? { appealRejected: true } : {}) };
  const until = start + POLICY.conduct.noShowPauseDays * DAY;
  return +now < until ? { kind: 'paused', triggeredAt, until } : { kind: 'none' };
}

/** 이미 시작된(끝났을 수도 있는) 가장 최근 멈춤 기간 — 기다린 날에서 뺀다 (컨셉 v2 3.5) */
export function noShowPauseRange(state: Pick<AppState, 'noShowReports' | 'noShowAppeal'>, now: Date): { from: number; until: number } | null {
  const start = latestTrigger(state, now)?.start;
  if (start == null || +now < start) return null;
  return { from: start, until: start + POLICY.conduct.noShowPauseDays * DAY };
}

/** 소명은 알림을 받은 뒤 멈춤이 시작되기 전까지 한 번 보낼 수 있다 */
export function submitNoShowAppeal(state: AppState, text: string, now: Date): AppState {
  const status = noShowStatus(state, now);
  const body = text.trim().slice(0, POLICY.conduct.noShowAppealMaxChars);
  if (status.kind !== 'notice' || !body || state.noShowAppeal?.triggeredAt === status.triggeredAt) return state;
  return { ...state, noShowAppeal: { triggeredAt: status.triggeredAt, at: now.toISOString(), text: body, status: 'reviewing' } };
}

/** 미리보기 전용 — 사람이 소명을 읽고 낸 결과 */
export function decideMockNoShowAppeal(state: AppState, outcome: 'accepted' | 'rejected', now: Date): AppState {
  if (state.noShowAppeal?.status !== 'reviewing') return state;
  return { ...state, noShowAppeal: { ...state.noShowAppeal, status: outcome, decidedAt: now.toISOString() } };
}

export const introductionsPausedForNoShow = (state: Pick<AppState, 'noShowReports' | 'noShowAppeal'>, now: Date) =>
  noShowStatus(state, now).kind === 'paused';
