/**
 * 내 소개 상태 보기 (무시·노쇼·기다림 설계 9장) — 서버 계정이면 서버가 준 상태, 예시 계정이면 앱 안의 계산.
 * 이유·횟수·알린 사람은 서버도 보내지 않는다 (AGENTS.md 10.2 예외). 상태를 모르는 옛 서버면 안내가 없다
 */
import { GALPI_COPY, type IntroductionStandingDto } from '@prologue/shared';
import { POLICY } from '@prologue/shared/policy';
import { noShowStatus } from './no-show';
import type { AppState, GalpiMessage } from './types';

const DAY = 86_400_000;

export type NoShowView =
  | { kind: 'none' }
  | { kind: 'notice'; pauseFrom: number; appealRejected?: boolean }
  | { kind: 'reviewing' }
  | { kind: 'paused'; until: number }
  /** 사정을 받아들였다 — 며칠 동안만 보인다 */
  | { kind: 'accepted' };

type ServerSide = { serverLetters: boolean; serverStanding: IntroductionStandingDto | null };
type StandingState = Pick<AppState, 'noShowReports' | 'noShowAppeal'> & ServerSide;

const paused = (until: number, now: Date): NoShowView => (+now < until ? { kind: 'paused', until } : { kind: 'none' });

export function noShowView(state: StandingState, now: Date): NoShowView {
  if (!state.serverLetters) return noShowStatus(state, now);
  const notice = state.serverStanding?.noShow;
  if (!notice) return { kind: 'none' };
  if (notice.stage === 'reviewing' || notice.stage === 'accepted') return { kind: notice.stage };
  if (notice.stage === 'paused') return notice.until ? paused(Date.parse(notice.until), now) : { kind: 'none' };
  if (!notice.pauseFrom) return { kind: 'none' };
  // 받아 둔 뒤 때가 지났으면 다음에 받을 때까지 멈춤으로 보인다 — 늦은 사정을 적게 하지 않는다
  const pauseFrom = Date.parse(notice.pauseFrom);
  if (+now >= pauseFrom) return paused(pauseFrom + POLICY.conduct.noShowPauseDays * DAY, now);
  return { kind: 'notice', pauseFrom, ...(notice.appealRejected ? { appealRejected: true } : {}) };
}

/** 새 편지가 준 동안 끝나는 날. 예시 계정은 소개 줄(IntroductionRequestRow)이 따로 말한다 */
export function slowedUntil(state: ServerSide, now: Date): Date | null {
  const until = state.serverLetters ? state.serverStanding?.slowedUntil : null;
  return until && Date.parse(until) > +now ? new Date(until) : null;
}

/** 사정을 다 보내지 못했는데 때가 지났다 — 쓴 글과 까닭을 보인다. 보냈으면 화면이 글을 비운다 */
export const appealTooLate = (view: NoShowView, draft: string): boolean =>
  (view.kind === 'paused' || view.kind === 'none') && draft.trim() !== '';

const CONDUCT_NOTES: readonly string[] = [GALPI_COPY.conduct.slowed, GALPI_COPY.conduct.noShowNotice, GALPI_COPY.conduct.appealResult];

/** 갈피가 가장 최근에 한 상태 안내의 번호 — 바뀌면 내 소개 상태를 다시 받는다 */
export function lastConductNote(messages: readonly GalpiMessage[]): string | undefined {
  return messages.findLast(m => m.kind === 'text' && m.from === 'galpi' && CONDUCT_NOTES.includes(m.text))?.id;
}
