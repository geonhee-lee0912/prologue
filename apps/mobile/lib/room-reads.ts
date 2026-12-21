/**
 * 사람 대화 읽은 위치를 계정별로 기기에 남긴다 — 앱을 다시 켜도 읽은 대화에 안 읽은 표시가 다시 생기지 않게 (리뷰 12-21).
 * 갈피 대화의 읽은 위치(galpi-home)와 같은 방식
 */
import { roomReadPositions } from '../domain/room-read';
import { useAppStore } from '../state/app-store';
import { authStorage, readDeviceItem, writeDeviceItem } from './auth-storage';

const readKey = (account: string) => 'prologue.roomReads.' + account;

/** 기기에 남긴 값 — 없거나 깨졌으면 빈 것 */
export function parseRoomReads(raw: string | null): Record<string, string> {
  try {
    const value: unknown = raw ? JSON.parse(raw) : null;
    if (!value || typeof value !== 'object' || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter((e): e is [string, string] => typeof e[1] === 'string'));
  } catch {
    return {};
  }
}

export async function loadRoomReads(account: string): Promise<Record<string, string>> {
  return parseRoomReads(await readDeviceItem(readKey(account)));
}

type ReadState = { serverRooms: boolean; connections: { id: string; lastReadAt: string | null }[] };
type SaveDeps = { currentAccount: () => Promise<string | null>; save: (account: string, reads: Record<string, string>) => Promise<void> };

const liveSave: SaveDeps = {
  currentAccount: () => authStorage.storedAccount(),
  save: (account, reads) => writeDeviceItem(readKey(account), JSON.stringify(reads)),
};

/**
 * 스토어 상태를 받을 때마다 부른다 — 위치가 바뀌었을 때만 계정을 읽고 저장한다.
 * 서버 대화방을 받기 전(예시 계정·로그아웃 뒤)에는 남기지 않는다 — 받을 때 남긴 위치를 함께 되살린다(rooms-sync)
 */
export function roomReadSaver(deps: SaveDeps = liveSave): (state: ReadState) => Promise<void> {
  let last: string | null = null;
  return async state => {
    if (!state.serverRooms) return;
    const reads = roomReadPositions(state.connections);
    const key = JSON.stringify(reads);
    if (key === last) return;
    last = key;
    const account = await deps.currentAccount().catch(() => null);
    if (!account) { last = null; return; }
    await deps.save(account, reads).catch(() => { if (last === key) last = null; });
  };
}

/** 앱이 켜져 있는 동안 읽은 위치를 기기에 남긴다 — 해제 함수를 돌려준다 */
export function startRoomReadPersistence(): () => void {
  const save = roomReadSaver();
  return useAppStore.subscribe(state => { void save(state); });
}
