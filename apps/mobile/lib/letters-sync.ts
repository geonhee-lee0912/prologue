/**
 * 편지 동작을 서버 계정이면 서버로, 예시 계정이면 앱 안에서 (소개 엔진과 편지 설계 6장).
 * 서버 계정은 편지를 서버에서 한 번 받은 뒤(serverLetters) 편지 동작이 서버로 간다 — 서버 편지는 서버에서만 오기 때문이다.
 * 서버 계정에서는 연결권을 고르지 않는다 — 연결권 정산은 사람과의 대화 단계(②)에서 잇는다.
 * 실패하면 이유를 돌려주고, 로그인이 풀린 게 아니면 서버의 지금 편지를 다시 받아 화면을 맞춘다.
 * 기다리는 사이 계정이 바뀌거나 로그아웃했으면 돌아온 편지를 버린다 — 다른 사람의 편지가 새 계정 화면에 들어가지 않게
 */
import type { IntroductionStandingDto, LetterAnswerInput, LetterDto, LettersDto, LetterStoryChangeInput } from '@prologue/shared';
import type { GalpiFailure } from '../domain/galpi-sync';
import type { OwnStoryChange } from '../domain/own-letter-stories';
import { useAppStore } from '../state/app-store';
import { authStorage } from './auth-storage';
import { galpiUsesServer } from './galpi-server';
import { answerServerLetter, appealServerNoShow, blockServerLetter, changeServerLetterStory, fetchServerLetters, leadServerStory, pauseServerLetters, shareServerLetter, type LetterServerResult } from './letters-server';

type SyncState = {
  serverLetters: boolean;
  allowProfileSharing: (id: string) => void;
  withdrawProfileSharing: (id: string) => void;
  answerLetter: (id: string, answer: 'accept' | 'pass', options?: { reason?: string; ticketId?: string }) => void;
  changeOwnLetterStory: (id: string, storyId: string | null, change: OwnStoryChange) => void;
  setSetting: (key: 'pauseLetters' | 'leadWithStory', value: boolean) => void;
  blockIntroduction: (target: { letterId?: string; roomId?: string }) => void;
  showServerLetters: (value: LettersDto) => void;
  showServerLetter: (value: LetterDto) => void;
  showServerPause: (paused: boolean) => void;
  submitNoShowAppeal: (text: string) => boolean;
  showServerStanding: (value: IntroductionStandingDto) => void;
  showServerLead: (on: boolean) => void;
};

export type LetterSyncDeps = {
  state: () => SyncState;
  usesServer: () => Promise<boolean>;
  /** 지금 로그인한 계정 — 없으면 null */
  currentAccount: () => Promise<string | null>;
  list: () => Promise<LetterServerResult<LettersDto>>;
  share: (id: string) => Promise<LetterServerResult<LetterDto>>;
  story: (id: string, storyId: string, change: LetterStoryChangeInput) => Promise<LetterServerResult<LetterDto>>;
  answer: (id: string, input: LetterAnswerInput) => Promise<LetterServerResult<LetterDto>>;
  block: (id: string) => Promise<LetterServerResult<LetterDto>>;
  pause: (paused: boolean) => Promise<LetterServerResult<{ paused: boolean }>>;
  appeal: (text: string) => Promise<LetterServerResult<IntroductionStandingDto>>;
  lead: (on: boolean) => Promise<LetterServerResult<{ leadWithStory: boolean }>>;
  newStoryId: () => string;
};

const live: LetterSyncDeps = {
  state: () => useAppStore.getState(),
  usesServer: () => galpiUsesServer(),
  currentAccount: () => authStorage.storedAccount(),
  list: () => fetchServerLetters(),
  share: id => shareServerLetter(id),
  story: (id, storyId, change) => changeServerLetterStory(id, storyId, change),
  answer: (id, input) => answerServerLetter(id, input),
  block: id => blockServerLetter(id),
  pause: paused => pauseServerLetters(paused),
  appeal: text => appealServerNoShow(text),
  lead: on => leadServerStory(on),
  newStoryId: () => `n${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
};

export type LetterSyncResult = 'ok' | GalpiFailure;

/** 가장 최근 편지 받기·동작의 번호 — 더 새 결과가 먼저 적용됐으면 늦게 온 받기 결과를 버린다 */
let latestLetters = 0;
/** 지금 받는 중인 목록 수 */
let refreshing = 0;

const accountNow = (deps: LetterSyncDeps) => deps.currentAccount().catch(() => null);

/** 서버 계정이면 편지를 받아 놓는다 — 갈피 대화방·홈을 볼 때, 편지 카드가 새로 왔을 때 */
export async function refreshServerLetters(deps: LetterSyncDeps = live): Promise<void> {
  if (!(await deps.usesServer())) return;
  const ticket = ++latestLetters;
  refreshing += 1;
  const account = await accountNow(deps);
  const result = await deps.list().finally(() => { refreshing -= 1; });
  if (result.kind !== 'ok' || !account || ticket !== latestLetters) return;
  if (await accountNow(deps) !== account || ticket !== latestLetters) return;
  deps.state().showServerLetters(result.value);
}

/** 상태만 돌아온 동작 — 먼저 떠난 목록이 방금 바꾼 것을 덮지 않게 버리고, 버린 목록(새 편지가 있을 수 있다)은 다시 받는다 */
function dropOlderList(deps: LetterSyncDeps): void {
  latestLetters += 1;
  if (refreshing > 0) void refreshServerLetters(deps);
}

async function settle(account: string | null, call: Promise<LetterServerResult<LetterDto>>, deps: LetterSyncDeps,
  beforeShow?: () => void): Promise<LetterSyncResult> {
  const result = await call;
  if (!account || await accountNow(deps) !== account) return 'login';
  if (result.kind === 'ok') {
    latestLetters += 1;
    beforeShow?.();
    deps.state().showServerLetter(result.value);
    return 'ok';
  }
  if (result.reason !== 'login') await refreshServerLetters(deps);
  return result.reason;
}

export async function shareLetterOn(id: string, deps: LetterSyncDeps = live): Promise<LetterSyncResult> {
  const state = deps.state();
  if (!state.serverLetters) { state.allowProfileSharing(id); return 'ok'; }
  const account = await accountNow(deps);
  return settle(account, deps.share(id), deps);
}

/** 공개 허락 거두기 — 편지를 닫는다(이유 없이 넘기기와 같음) */
export async function withdrawLetterOn(id: string, deps: LetterSyncDeps = live): Promise<LetterSyncResult> {
  const state = deps.state();
  if (!state.serverLetters) { state.withdrawProfileSharing(id); return 'ok'; }
  const account = await accountNow(deps);
  return settle(account, deps.answer(id, { answer: 'pass' }), deps);
}

export async function answerLetterOn(id: string, answer: 'accept' | 'pass', options: { reason?: string; ticketId?: string } = {},
  deps: LetterSyncDeps = live): Promise<LetterSyncResult> {
  const state = deps.state();
  if (!state.serverLetters) { state.answerLetter(id, answer, options); return 'ok'; }
  const reason = options.reason?.trim();
  const account = await accountNow(deps);
  return settle(account, deps.answer(id, answer === 'accept' ? { answer } : { answer, ...(reason ? { reason } : {}) }), deps);
}

export async function changeOwnStoryOn(id: string, storyId: string | null, change: OwnStoryChange, deps: LetterSyncDeps = live): Promise<LetterSyncResult> {
  const state = deps.state();
  if (!state.serverLetters) { state.changeOwnLetterStory(id, storyId, change); return 'ok'; }
  const account = await accountNow(deps);
  return settle(account, deps.story(id, storyId ?? deps.newStoryId(), change), deps);
}

/**
 * 편지 상대 차단 — 서버 계정이면 서버에 남긴 뒤(편지는 양쪽 모두 닫힌다) 이 기기에도 차단으로 둔다.
 * 서버에 남기지 못하면 이 기기에서도 차단하지 않는다 — 차단된 줄 알지만 상대 쪽 편지는 열려 있는 일이 없게
 */
export async function blockLetterOn(id: string, deps: LetterSyncDeps = live): Promise<LetterSyncResult> {
  const state = deps.state();
  if (!state.serverLetters) { state.blockIntroduction({ letterId: id }); return 'ok'; }
  return blockOnServer(id, deps);
}

/**
 * 서버 대화방에서 한 차단 — 대화방 번호가 편지 번호다. 대화방이 서버에서 왔으면 편지 목록을 아직 못 받았어도
 * 서버에 남긴다(대화 탭으로 바로 들어오면 편지는 아직 받지 않았다). 남기지 못하면 이 기기에서도 차단하지 않는다 (Codex 리뷰 12-21)
 */
export async function blockServerRoomLetterOn(id: string, deps: LetterSyncDeps = live): Promise<LetterSyncResult> {
  return blockOnServer(id, deps);
}

async function blockOnServer(id: string, deps: LetterSyncDeps): Promise<LetterSyncResult> {
  const account = await accountNow(deps);
  return settle(account, deps.block(id), deps, () => deps.state().blockIntroduction({ letterId: id }));
}

/** 소개 쉬기 — 서버 계정이면 서버에 저장한다. 편지를 받기 전에도 설정할 수 있어 로그인으로 가른다 */
export async function setLetterPauseOn(paused: boolean, deps: LetterSyncDeps = live): Promise<LetterSyncResult> {
  if (!(await deps.usesServer())) { deps.state().setSetting('pauseLetters', paused); return 'ok'; }
  const account = await accountNow(deps);
  const result = await deps.pause(paused);
  if (!account || await accountNow(deps) !== account) return 'login';
  if (result.kind === 'failed') return result.reason;
  deps.state().showServerPause(result.value.paused);
  return 'ok';
}

/** 만남에 관한 안내에 사정 보내기 — 실패하면 지금 상태를 다시 받는다(때가 지났으면 화면이 멈춤으로 바뀐다). 쓴 글은 화면이 갖고 있다 */
export async function sendNoShowAppealOn(text: string, deps: LetterSyncDeps = live): Promise<LetterSyncResult> {
  if (!(await deps.usesServer())) return deps.state().submitNoShowAppeal(text) ? 'ok' : 'failed';
  const account = await accountNow(deps);
  const result = await deps.appeal(text);
  if (!account || await accountNow(deps) !== account) return 'login';
  if (result.kind === 'failed') {
    if (result.reason !== 'login') await refreshServerLetters(deps);
    return result.reason;
  }
  dropOlderList(deps);
  deps.state().showServerStanding(result.value);
  return 'ok';
}

/** 이야기 먼저 보여 주기 — 서버 계정이면 서버에 저장한 뒤 화면에 둔다 */
export async function setLeadWithStoryOn(on: boolean, deps: LetterSyncDeps = live): Promise<LetterSyncResult> {
  if (!(await deps.usesServer())) { deps.state().setSetting('leadWithStory', on); return 'ok'; }
  const account = await accountNow(deps);
  const result = await deps.lead(on);
  if (!account || await accountNow(deps) !== account) return 'login';
  if (result.kind === 'failed') return result.reason;
  dropOlderList(deps);
  deps.state().showServerLead(result.value.leadWithStory);
  return 'ok';
}
