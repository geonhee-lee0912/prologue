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

const readKey = (account: string) => 'prologue.galpiReadThrough.' + account;

type HomeDeps = {
  currentAccount: () => Promise<string | null>;
  loadReadThrough: (account: string) => Promise<string | null>;
  open: () => Promise<GalpiServerResult>;
  restoreRead: (at: string | null) => void;
  show: (messages: GalpiMessage[]) => void;
  setInput: (input: GalpiInputState) => void;
};

const liveHome: HomeDeps = {
  currentAccount: () => authStorage.currentAccount(),
  loadReadThrough: account => readDeviceItem(readKey(account)),
  open: () => openGalpi(),
  restoreRead: at => useAppStore.getState().restoreGalpiRead(at),
  show: messages => useAppStore.getState().showServerGalpi(messages),
  setInput: input => useAppStore.getState().setGalpiInput(input),
};

/** 'mock' = 로그인 안 함(앱 안의 예시로 돈다), 'server' = 로그인(가져오기가 실패해도 'server') */
export async function refreshGalpiHome(deps: HomeDeps = liveHome): Promise<'mock' | 'server'> {
  const account = await deps.currentAccount().catch(() => null);
  if (!account) return 'mock';
  const stored = await deps.loadReadThrough(account).catch(() => undefined);
  if (stored !== undefined) deps.restoreRead(stored);
  const result = await deps.open();
  if (result.kind === 'ok') {
    deps.show(result.messages);
    if (result.input) deps.setInput(result.input);
  }
  return 'server';
}

type ReadState = Pick<AppState, 'galpiMessages' | 'letters' | 'connections' | 'galpiLastReadAt' | 'galpiReadIds'>;
type SaveDeps = { currentAccount: () => Promise<string | null>; save: (account: string, at: string) => Promise<void> };

const liveSave: SaveDeps = {
  currentAccount: () => authStorage.currentAccount(),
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

/** 앱이 켜져 있는 동안 읽은 위치를 기기에 남긴다 — 해제 함수를 돌려준다 */
export function startGalpiReadPersistence(): () => void {
  const save = galpiReadSaver();
  return useAppStore.subscribe(state => { void save(state); });
}
