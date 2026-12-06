/**
 * 출시 전 모이는 기간 — 컨셉 v2 8장
 *
 * 처음에는 소개 없이 앱을 연다. 모이는 동안은 갈피 대화를 누구나 무료로 쓰고, 판매·체험·구독 권유는 멈춘다(운영자 결정 12-05).
 * 진행률은 운영자가 인원을 보고 직접 넣는 값이고(운영자 결정 12-05), 앱은 그 숫자를 보여 주기만 한다. 100%가 곧 열림이다.
 * 여는 인원 기준은 공개 저장소에 두지 않는다.
 */
import type { AppState } from './types';

export const gathering = (state: Pick<AppState, 'launch'>) => state.launch.openedAt === null;

/** 갈피가 가끔 말로 전한다 — 25% 단위를 넘을 때만 */
export function launchProgressNote(previous: number, next: number): string | null {
  const step = (p: number) => Math.floor(Math.min(p, 99) / 25);
  if (next >= 100 || step(next) <= step(previous) || next < 25) return null;
  return `소개가 열리기까지 ${Math.floor(next)}%까지 왔어요. 사람이 충분히 모이면 바로 알려 드릴게요.`;
}

export const LAUNCH_OPENED_NOTE = '소개가 열렸어요. 잘 맞는 분이 나타나면 편지로 알려 드릴게요. 기다리는 동안 아무에게도 보이지 않아요.';
export const LAUNCH_READY_NOTE = '소개 준비를 마쳤어요. 사람이 충분히 모이면 소개가 열리고, 그때부터 잘 맞는 분을 찾아 편지로 알려 드릴게요.';
