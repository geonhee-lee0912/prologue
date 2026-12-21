import { describe, expect, it } from 'vitest';
import { ROOM_POLL_MS, shouldPollRoom } from './room-poll';
import type { Connection } from './types';

const room = (ended: boolean): Connection => ({ id: 'R1', letterId: 'R1', name: '민준', photoUri: null, ended, celebrated: true, messages: [], lastReadAt: null });

describe('대화방 몇 초마다 받기 (사람과의 대화 설계 9장)', () => {
  it('서버 계정의 끝나지 않은 대화방만 받는다', () => {
    expect(shouldPollRoom(room(false), true)).toBe(true);
    expect(shouldPollRoom(room(true), true)).toBe(false);
    expect(shouldPollRoom(room(false), false)).toBe(false);
    expect(shouldPollRoom(undefined, true)).toBe(false);
  });

  it('간격은 갈피 대화와 같은 4초', () => {
    expect(ROOM_POLL_MS).toBe(4_000);
  });
});
