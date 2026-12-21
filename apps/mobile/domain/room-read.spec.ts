import { describe, expect, it, vi } from 'vitest';
import { roomReadPositions, withRestoredRoomReads } from './room-read';
import { parseRoomReads, roomReadSaver } from '../lib/room-reads';

vi.mock('../lib/auth-storage', () => ({ authStorage: {}, readDeviceItem: vi.fn(), writeDeviceItem: vi.fn() }));
vi.mock('../state/app-store', () => ({ useAppStore: { getState: () => ({}), subscribe: vi.fn(() => () => {}) } }));

const room = (id: string, lastReadAt: string | null) => ({ id, lastReadAt });

describe('사람 대화 읽은 위치 — 앱을 다시 켜도 읽은 대화에 안 읽은 표시가 다시 생기지 않게 (리뷰 12-21)', () => {
  it('읽은 대화방만 위치를 남긴다', () => {
    expect(roomReadPositions([room('R1', '2026-12-22T01:00:00.000Z'), room('R2', null)])).toEqual({ R1: '2026-12-22T01:00:00.000Z' });
  });

  it('기기에 남긴 위치를 되살린다 — 더 뒤의 위치가 이긴다, 남긴 것이 없는 대화방은 그대로', () => {
    const rooms = [room('R1', null), room('R2', '2026-12-22T05:00:00.000Z'), room('R3', null)];
    const stored = { R1: '2026-12-22T01:00:00.000Z', R2: '2026-12-22T02:00:00.000Z' };
    expect(withRestoredRoomReads(rooms, stored).map(r => r.lastReadAt)).toEqual(['2026-12-22T01:00:00.000Z', '2026-12-22T05:00:00.000Z', null]);
  });

  it('읽은 위치가 남아 있는 대화방은 이미 열어 본 것 — 갈피의 "연결됐어요" 말이 다시 나오지 않는다', () => {
    const rooms = [{ ...room('R1', null), celebrated: false }, { ...room('R2', null), celebrated: false }];
    const restored = withRestoredRoomReads(rooms, { R1: '2026-12-22T01:00:00.000Z' });
    expect(restored.map(r => r.celebrated)).toEqual([true, false]);
  });

  it('남긴 값이 깨져 있으면 없는 것으로 본다', () => {
    expect(parseRoomReads(null)).toEqual({});
    expect(parseRoomReads('not json')).toEqual({});
    expect(parseRoomReads('[1,2]')).toEqual({});
    expect(parseRoomReads('{"R1":"2026-12-22T01:00:00.000Z","R2":3}')).toEqual({ R1: '2026-12-22T01:00:00.000Z' });
  });
});

describe('roomReadSaver — 서버 계정의 읽은 위치를 계정별로 기기에 남긴다', () => {
  const state = (serverRooms: boolean, lastReadAt: string | null) => ({ serverRooms, connections: [room('R1', lastReadAt)] });

  it('바뀌었을 때만 지금 계정으로 남긴다', async () => {
    const save = vi.fn(async () => {});
    const saver = roomReadSaver({ currentAccount: async () => 'u1', save });
    await saver(state(true, 'A'));
    await saver(state(true, 'A'));
    await saver(state(true, 'B'));
    expect(save.mock.calls).toEqual([['u1', { R1: 'A' }], ['u1', { R1: 'B' }]]);
  });

  it('서버 대화방을 받기 전(예시 계정·로그아웃)과 계정이 없을 때는 남기지 않는다', async () => {
    const save = vi.fn(async () => {});
    await roomReadSaver({ currentAccount: async () => 'u1', save })(state(false, 'A'));
    await roomReadSaver({ currentAccount: async () => null, save })(state(true, 'A'));
    expect(save).not.toHaveBeenCalled();
  });
});
