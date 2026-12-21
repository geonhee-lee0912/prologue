import type { PersonMessageDto, RoomDto } from '@prologue/shared';
import { describe, expect, it } from 'vitest';
import { addPendingMessage, appendServerMessages, connectionFromServer, failPendingMessage, mergeServerRooms, mergeServerRoom, withoutConnection, withRoomPhotoBase } from './rooms-server';
import type { Connection } from './types';

const room = (over: Partial<RoomDto> = {}): RoomDto => ({
  id: 'R1', name: '민준', photoUrl: 'https://api/letter-photos/t', connectedAt: '2026-12-22T00:00:00.000Z', ended: null, lastMessage: null, ...over,
});
const msg = (id: string, from: 'me' | 'them', at: string, clientId?: string): PersonMessageDto => ({ id, from, text: `글 ${id}`, at, ...(clientId ? { clientId } : {}) });

describe('서버 대화방 → 앱 대화', () => {
  it('대화방 번호가 대화·편지 번호가 되고, 진행 중이면 끝나지 않았다', () => {
    expect(connectionFromServer(room(), undefined)).toEqual({
      id: 'R1', letterId: 'R1', name: '민준', photoUri: 'https://api/letter-photos/t', connectedAt: '2026-12-22T00:00:00.000Z',
      ended: false, celebrated: false, messages: [], lastReadAt: null,
    });
  });

  it.each([
    ['me', 'me'], ['them', 'them'], ['faded', 'faded'], ['closed', 'closed'],
  ] as const)('끝난 까닭 %s → %s', (kind, endKind) => {
    const c = connectionFromServer(room({ ended: { at: '2026-12-23T00:00:00.000Z', kind }, photoUrl: null }), undefined);
    expect(c).toMatchObject({ ended: true, endedAt: '2026-12-23T00:00:00.000Z', endKind, photoUri: null });
  });

  it('이 기기의 표시(읽은 위치·축하·더 기다릴게요)와 받아 둔 메시지는 남긴다', () => {
    const before: Connection = {
      id: 'R1', letterId: 'R1', name: '민준', photoUri: null, ended: false, celebrated: true, lastReadAt: '2026-12-22T01:00:00.000Z',
      fadeCheckDismissedFor: 'm1', messages: [{ id: 'm1', from: 'me', text: '안녕', at: '2026-12-22T01:00:00.000Z' }],
    };
    expect(connectionFromServer(room(), before)).toMatchObject({ celebrated: true, lastReadAt: before.lastReadAt, fadeCheckDismissedFor: 'm1', messages: before.messages });
  });

  it('서버에 없는 대화방은 남기지 않는다', () => {
    const old = connectionFromServer(room({ id: 'GONE' }), undefined);
    const next = mergeServerRooms({ connections: [old] }, [room()]);
    expect(next.connections.map(c => c.id)).toEqual(['R1']);
  });

  it('대화방 하나만 바꾸거나 더한다', () => {
    const state = mergeServerRooms({ connections: [] }, [room()]);
    const ended = mergeServerRoom(state, room({ ended: { at: '2026-12-23T00:00:00.000Z', kind: 'me' } }));
    expect(ended.connections[0]).toMatchObject({ id: 'R1', ended: true, endKind: 'me' });
  });

  it('사진은 API 주소를 붙인다', () => {
    expect(withRoomPhotoBase(room({ photoUrl: 'letter-photos/t' }), 'https://api.test/v1/').photoUrl).toBe('https://api.test/v1/letter-photos/t');
    expect(withRoomPhotoBase(room({ photoUrl: null }), 'https://api.test').photoUrl).toBeNull();
  });
});

describe('메시지 받기·보내기', () => {
  const base = () => mergeServerRooms({ connections: [] }, [room()]);

  it('받은 메시지는 번호로 겹치지 않게 뒤에 붙는다', () => {
    let state = appendServerMessages(base(), 'R1', [msg('a', 'them', '2026-12-22T01:00:00.000Z')]);
    state = appendServerMessages(state, 'R1', [msg('a', 'them', '2026-12-22T01:00:00.000Z'), msg('b', 'them', '2026-12-22T02:00:00.000Z')]);
    expect(state.connections[0].messages.map(m => m.id)).toEqual(['a', 'b']);
  });

  it('보내는 중인 말풍선은 서버의 같은 보낼 번호 메시지로 바뀌고, 받은 메시지는 그 앞에 선다', () => {
    let state = addPendingMessage(base(), 'R1', 'c1', '안녕하세요', '2026-12-22T01:00:00.000Z');
    expect(state.connections[0].messages[0]).toMatchObject({ id: 'c1', clientId: 'c1', from: 'me', sending: true });
    state = appendServerMessages(state, 'R1', [msg('x', 'them', '2026-12-22T00:59:00.000Z')]);
    expect(state.connections[0].messages.map(m => m.id)).toEqual(['x', 'c1']);
    state = appendServerMessages(state, 'R1', [msg('s1', 'me', '2026-12-22T01:00:01.000Z', 'c1')]);
    expect(state.connections[0].messages.map(m => m.id)).toEqual(['x', 's1']);
    expect(state.connections[0].messages[1]).not.toHaveProperty('sending');
  });

  it('보내기에 실패하면 실패로 남고, 다시 보내면 같은 번호로 보내는 중이 된다', () => {
    let state = addPendingMessage(base(), 'R1', 'c1', '안녕하세요', '2026-12-22T01:00:00.000Z');
    state = failPendingMessage(state, 'R1', 'c1');
    expect(state.connections[0].messages[0]).toMatchObject({ id: 'c1', failed: true });
    expect(state.connections[0].messages[0]).not.toHaveProperty('sending');
    state = addPendingMessage(state, 'R1', 'c1', '안녕하세요', '2026-12-22T01:05:00.000Z');
    expect(state.connections[0].messages).toHaveLength(1);
    expect(state.connections[0].messages[0]).toMatchObject({ sending: true });
    expect(state.connections[0].messages[0]).not.toHaveProperty('failed');
  });

  it('없는 대화방에는 아무것도 하지 않는다', () => {
    const state = base();
    expect(appendServerMessages(state, 'NONE', [msg('a', 'them', '2026-12-22T01:00:00.000Z')])).toEqual(state);
  });
});

describe('나가기', () => {
  it('그 대화만 이 기기에서 지운다', () => {
    const state = mergeServerRooms({ connections: [] }, [room(), room({ id: 'R2' })]);
    expect(withoutConnection(state, 'R1').connections.map(c => c.id)).toEqual(['R2']);
  });
});
