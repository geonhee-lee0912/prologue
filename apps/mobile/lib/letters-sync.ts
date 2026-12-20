/**
 * 편지 동작을 서버 계정이면 서버로, 예시 계정이면 앱 안에서 (소개 엔진과 편지 설계 6장).
 * 서버 계정은 편지를 서버에서 한 번 받은 뒤(serverLetters) 편지 동작이 서버로 간다 — 서버 편지는 서버에서만 오기 때문이다.
 * 서버 계정에서는 연결권을 고르지 않는다 — 연결권 정산은 사람과의 대화 단계(②)에서 잇는다.
 * 실패하면 이유를 돌려주고, 로그인이 풀린 게 아니면 서버의 지금 편지를 다시 받아 화면을 맞춘다
 */
import type { LetterAnswerInput, LetterDto, LettersDto, LetterStoryChangeInput } from '@prologue/shared';
import type { GalpiFailure } from '../domain/galpi-sync';
import type { OwnStoryChange } from '../domain/own-letter-stories';
import { useAppStore } from '../state/app-store';
import { galpiUsesServer } from './galpi-server';
import { answerServerLetter, changeServerLetterStory, fetchServerLetters, pauseServerLetters, shareServerLetter, type LetterServerResult } from './letters-server';

type SyncState = {
  serverLetters: boolean;
  allowProfileSharing: (id: string) => void;
  withdrawProfileSharing: (id: string) => void;
  answerLetter: (id: string, answer: 'accept' | 'pass', options?: { reason?: string; ticketId?: string }) => void;
  changeOwnLetterStory: (id: string, storyId: string | null, change: OwnStoryChange) => void;
  setSetting: (key: 'pauseLetters', value: boolean) => void;
  showServerLetters: (value: LettersDto) => void;
  showServerLetter: (value: LetterDto) => void;
  showServerPause: (paused: boolean) => void;
};

export type LetterSyncDeps = {
  state: () => SyncState;
  usesServer: () => Promise<boolean>;
  list: () => Promise<LetterServerResult<LettersDto>>;
  share: (id: string) => Promise<LetterServerResult<LetterDto>>;
  story: (id: string, storyId: string, change: LetterStoryChangeInput) => Promise<LetterServerResult<LetterDto>>;
  answer: (id: string, input: LetterAnswerInput) => Promise<LetterServerResult<LetterDto>>;
  pause: (paused: boolean) => Promise<LetterServerResult<{ paused: boolean }>>;
  newStoryId: () => string;
};

const live: LetterSyncDeps = {
  state: () => useAppStore.getState(),
  usesServer: () => galpiUsesServer(),
  list: () => fetchServerLetters(),
  share: id => shareServerLetter(id),
  story: (id, storyId, change) => changeServerLetterStory(id, storyId, change),
  answer: (id, input) => answerServerLetter(id, input),
  pause: paused => pauseServerLetters(paused),
  newStoryId: () => `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
};

export type LetterSyncResult = 'ok' | GalpiFailure;

/** 서버 계정이면 편지를 받아 놓는다 — 갈피 대화방·홈을 볼 때, 편지 카드가 새로 왔을 때 */
export async function refreshServerLetters(deps: LetterSyncDeps = live): Promise<void> {
  if (!(await deps.usesServer())) return;
  const result = await deps.list();
  if (result.kind === 'ok') deps.state().showServerLetters(result.value);
}

async function settle(result: LetterServerResult<LetterDto>, deps: LetterSyncDeps): Promise<LetterSyncResult> {
  if (result.kind === 'ok') {
    deps.state().showServerLetter(result.value);
    return 'ok';
  }
  if (result.reason !== 'login') await refreshServerLetters(deps);
  return result.reason;
}

export async function shareLetterOn(id: string, deps: LetterSyncDeps = live): Promise<LetterSyncResult> {
  const state = deps.state();
  if (!state.serverLetters) { state.allowProfileSharing(id); return 'ok'; }
  return settle(await deps.share(id), deps);
}

/** 공개 허락 거두기 — 편지를 닫는다(이유 없이 넘기기와 같음) */
export async function withdrawLetterOn(id: string, deps: LetterSyncDeps = live): Promise<LetterSyncResult> {
  const state = deps.state();
  if (!state.serverLetters) { state.withdrawProfileSharing(id); return 'ok'; }
  return settle(await deps.answer(id, { answer: 'pass' }), deps);
}

export async function answerLetterOn(id: string, answer: 'accept' | 'pass', options: { reason?: string; ticketId?: string } = {},
  deps: LetterSyncDeps = live): Promise<LetterSyncResult> {
  const state = deps.state();
  if (!state.serverLetters) { state.answerLetter(id, answer, options); return 'ok'; }
  const reason = options.reason?.trim();
  return settle(await deps.answer(id, answer === 'accept' ? { answer } : { answer, ...(reason ? { reason } : {}) }), deps);
}

export async function changeOwnStoryOn(id: string, storyId: string | null, change: OwnStoryChange, deps: LetterSyncDeps = live): Promise<LetterSyncResult> {
  const state = deps.state();
  if (!state.serverLetters) { state.changeOwnLetterStory(id, storyId, change); return 'ok'; }
  return settle(await deps.story(id, storyId ?? deps.newStoryId(), change), deps);
}

/** 소개 쉬기 — 서버 계정이면 서버에 저장한다. 편지를 받기 전에도 설정할 수 있어 로그인으로 가른다 */
export async function setLetterPauseOn(paused: boolean, deps: LetterSyncDeps = live): Promise<LetterSyncResult> {
  if (!(await deps.usesServer())) { deps.state().setSetting('pauseLetters', paused); return 'ok'; }
  const result = await deps.pause(paused);
  if (result.kind === 'failed') return result.reason;
  deps.state().showServerPause(result.value.paused);
  return 'ok';
}
