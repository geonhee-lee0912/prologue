/**
 * 홈의 갈피 줄 — 홈에 들어오거나 앱으로 돌아올 때 갈피의 말을 서버에서 가져온다(첫 만남 호출, AI 없음).
 * 안 읽은 개수는 이 기기에서 차례로 읽은 위치부터 센다. 그 위치를 계정별로 기기에 남겨 앱을 다시 켜도 이어진다.
 * 실패는 조용히 — 홈은 가진 것을 그대로 보인다 (설계 2026-12-20 홈 갈피 줄 연결)
 */
import type { GalpiInputState } from '@prologue/shared';
import type { GalpiServerResult } from '../domain/galpi-sync';
import { galpiReadThrough } from '../domain/galpi-read';
import type { AppState, GalpiMessage } from '../domain/types';
import { useAppStore } from '../state/app-store';
import { authStorage, readDeviceItem, writeDeviceItem } from './auth-storage';
import { openGalpi } from './galpi-server';
import { refreshAccessToken } from './profile-server-live';

const readKey = (account: string) => 'prologue.galpiReadThrough.' + account;

type HomeDeps = {
  currentAccount: () => Promise<string | null>;
  loadReadThrough: (account: string) => Promise<string | null>;
  open: () => Promise<GalpiServerResult>;
  restoreRead: (at: string | null) => void;
  show: (messages: GalpiMessage[]) => void;
  setInput: (input: GalpiInputState) => void;
  /** 서버가 첫 소개 준비를 마쳤다고 할 때 (소개 준비 연결 설계) */
  setIntroReady?: (ready: boolean) => void;
  /** 접근 토큰을 새로 받는다 — 못 받으면 null */
  refreshToken: () => Promise<string | null>;
};

const liveHome: HomeDeps = {
  currentAccount: () => authStorage.storedAccount(),
  loadReadThrough: account => readDeviceItem(readKey(account)),
  open: () => openGalpi(),
  restoreRead: at => useAppStore.getState().restoreGalpiRead(at),
  show: messages => useAppStore.getState().showServerGalpi(messages),
  setInput: input => useAppStore.getState().setGalpiInput(input),
  setIntroReady: ready => useAppStore.getState().setIntroReady(ready),
  refreshToken: () => refreshAccessToken(),
};

type RestoreDeps = Pick<HomeDeps, 'currentAccount' | 'loadReadThrough' | 'restoreRead'>;

/** 기기에 남긴 읽은 위치를 되살린다 — 읽는 동안 계정이 바뀌면 버린다. 대화방으로 바로 들어올 때도 부른다 */
export async function restoreStoredGalpiRead(deps: RestoreDeps = liveHome): Promise<string | null> {
  const account = await deps.currentAccount().catch(() => null);
  if (!account) return null;
  const stored = await deps.loadReadThrough(account).catch(() => undefined);
  if (stored === undefined || await deps.currentAccount().catch(() => null) !== account) return account;
  deps.restoreRead(stored);
  return account;
}

/** 가장 최근 홈 가져오기의 번호 — 홈을 떠나거나 더 새 가져오기·대화방 열기가 오면 바뀌어, 늦게 온 결과를 버린다 */
let latestHomeRefresh = 0;

/** 홈을 떠날 때 부른다 — 이미 시작한 홈 가져오기의 결과를 적용하지 않는다(대화방의 더 새 대화를 덮지 않게) */
export function stopGalpiHomeRefresh(): void {
  latestHomeRefresh += 1;
}

/**
 * 'mock' = 로그인 안 함(앱 안의 예시로 돈다), 'server' = 로그인(가져오기가 실패해도 'server').
 * 토큰이 끝났으면 한 번 새로 받아 다시 부른다. 기다리는 동안 계정이 바뀌거나 홈을 떠났으면 결과를 버린다
 */
export async function refreshGalpiHome(deps: HomeDeps = liveHome): Promise<'mock' | 'server'> {
  const ticket = ++latestHomeRefresh;
  const account = await restoreStoredGalpiRead(deps);
  if (!account) return 'mock';
  let result = await deps.open();
  if (result.kind === 'failed' && result.reason === 'login' && await deps.refreshToken().catch(() => null)) result = await deps.open();
  if (result.kind !== 'ok' || ticket !== latestHomeRefresh) return 'server';
  if (await deps.currentAccount().catch(() => null) !== account || ticket !== latestHomeRefresh) return 'server';
  deps.show(result.messages);
  if (result.input) deps.setInput(result.input);
  if (result.introReady) deps.setIntroReady?.(true);
  return 'server';
}

type RoomDeps = RestoreDeps & Pick<HomeDeps, 'open'>;

/**
 * 대화방이 서버의 대화를 가져온다 — 먼저 기기에 남긴 읽은 위치를 되살리고(웹 새로고침처럼 홈을 거치지 않아도),
 * 진행 중인 홈 가져오기는 버린다(대화방이 더 새 대화를 가진다)
 */
export async function openGalpiRoom(deps: RoomDeps = liveHome): Promise<GalpiServerResult> {
  stopGalpiHomeRefresh();
  await restoreStoredGalpiRead(deps);
  return deps.open();
}

type ReadState = Pick<AppState, 'galpiMessages' | 'letters' | 'connections' | 'galpiLastReadAt' | 'galpiReadIds'>;
type SaveDeps = { currentAccount: () => Promise<string | null>; save: (account: string, at: string) => Promise<void> };

const liveSave: SaveDeps = {
  currentAccount: () => authStorage.storedAccount(),
  save: (account, at) => writeDeviceItem(readKey(account), at),
};

/**
 * 스토어 상태를 받을 때마다 부른다 — 위치가 바뀌었을 때만 계정을 읽고 저장한다(상태는 자주 바뀐다).
 * 비워진 상태(null — 로그아웃·계정 바뀜)는 남기지 않고, 그다음 위치는 새로 저장한다
 */
export function galpiReadSaver(deps: SaveDeps = liveSave): (state: ReadState) => Promise<void> {
  let last: string | null = null;
  return async state => {
    const at = galpiReadThrough(state);
    if (at === last) return;
    last = at;
    if (at === null) return;
    const account = await deps.currentAccount().catch(() => null);
    if (!account) return;
    await deps.save(account, at).catch(() => { if (last === at) last = null; });
  };
}

/** 개발 중 시안 화면(기기 프레임·?preview=) — 앱 안의 예시라 진짜 계정의 읽은 위치로 남기면 안 된다 */
function previewSession(): boolean {
  if (!__DEV__ || typeof window === 'undefined' || !window.location) return false;
  return window.name === 'prologue-device-frame' || new URLSearchParams(window.location.search).has('preview');
}

/** 앱이 켜져 있는 동안 읽은 위치를 기기에 남긴다 — 해제 함수를 돌려준다. 시안 화면에서는 남기지 않는다 */
export function startGalpiReadPersistence(preview = previewSession()): () => void {
  if (preview) return () => {};
  const save = galpiReadSaver();
  return useAppStore.subscribe(state => { void save(state); });
}
