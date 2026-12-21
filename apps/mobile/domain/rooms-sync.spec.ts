import type { AppointmentDto, AppointmentResultDto, PersonMessageDto, RoomDto, RoomsDto } from '@prologue/shared';
import { describe, expect, it } from 'vitest';
import { vi } from 'vitest';
import {
  acceptOn, cancelOn, declineOn, endRoomOn, leaveRoomOn, proposeOn, refreshRoomMessages, refreshServerRooms, openServerRoom, reportFadedRoomOn, reportRoomOn, sendRoomMessage, type RoomSyncDeps,
} from '../lib/rooms-sync';

vi.mock('../lib/auth-storage', () => ({ authStorage: {} }));
vi.mock('../state/app-store', () => ({ useAppStore: { getState: () => ({}) } }));

const room: RoomDto = { id: 'R1', name: '민준', photoUrl: null, connectedAt: '2026-12-22T00:00:00.000Z', ended: null, lastMessage: null, appointments: [] };
const sent: PersonMessageDto = { id: 's1', from: 'me', text: '안녕하세요', at: '2026-12-22T01:00:00.000Z', clientId: 'c1' };

const appt: AppointmentDto = { id: 'A1', from: 'them', when: '2026-12-24T09:30:00.000Z', place: '카페', status: 'confirmed' };
const card: PersonMessageDto = { id: 'n1', from: 'me', text: '카페 약속이 확정됐어요', at: '2026-12-22T02:00:00.000Z', kind: 'notice', appointmentId: 'A1' };
const apptResult: AppointmentResultDto = { messages: [card], appointments: [appt] };

function deps(serverRooms: boolean, overrides: Partial<RoomSyncDeps> = {}, messages: Record<string, { id: string; appointmentId?: string }[]> = {}, fetchedUpTo?: string) {
  const calls: string[] = [];
  const state = {
    serverRooms,
    connections: [{ id: 'R1', messages: messages.R1 ?? [], ...(fetchedUpTo ? { fetchedUpTo } : {}) }],
    sendToPerson: (id: string, text: string, proposal?: { place: string }, target?: string | { editPendingId: string }) => {
      calls.push(`mock:send:${id}:${text}${proposal ? ':' + proposal.place : ''}${target ? ':' + JSON.stringify(target) : ''}`); return true;
    },
    acceptMeeting: (id: string, messageId: string) => calls.push(`mock:accept:${id}:${messageId}`),
    declineMeeting: (id: string, messageId: string) => calls.push(`mock:decline:${id}:${messageId}`),
    cancelMeeting: (id: string, messageId: string) => calls.push(`mock:cancel:${id}:${messageId}`),
    showServerAppointments: (id: string, value: AppointmentDto[]) => calls.push(`show:appointments:${id}:${value.map(a => `${a.id}=${a.status}`).join(',')}`),
    endConnection: (id: string) => calls.push('mock:end:' + id),
    reportFadedConversation: (id: string) => calls.push('mock:faded:' + id),
    leaveConnection: (id: string) => calls.push('local:leave:' + id),
    showServerRooms: (value: RoomsDto, reads?: Record<string, string>) =>
      calls.push('show:rooms:' + value.rooms.length + (reads && Object.keys(reads).length ? ':' + JSON.stringify(reads) : '')),
    showServerRoom: (value: RoomDto) => calls.push('show:room:' + value.id),
    showServerMessages: (id: string, value: PersonMessageDto[], fetched?: boolean) =>
      calls.push(`show:messages:${id}:${value.map(m => m.id).join(',')}${fetched ? ':fetched' : ''}`),
    addPendingPersonMessage: (id: string, clientId: string, text: string) => calls.push(`pending:${id}:${clientId}:${text}`),
    failPersonMessage: (id: string, clientId: string) => calls.push(`fail:${id}:${clientId}`),
  };
  const d: RoomSyncDeps = {
    state: () => state,
    usesServer: async () => serverRooms,
    currentAccount: async () => 'A',
    loadReads: async () => ({}),
    list: async () => { calls.push('server:list'); return { kind: 'ok', value: { rooms: [room] } }; },
    messages: async (id, after) => { calls.push(`server:messages:${id}:${after ?? ''}`); return { kind: 'ok', value: { messages: [sent], ended: null, appointments: [] } }; },
    send: async (id, input) => { calls.push(`server:send:${id}:${input.clientId}:${input.text}`); return { kind: 'ok', value: sent }; },
    end: async id => { calls.push('server:end:' + id); return { kind: 'ok', value: room }; },
    faded: async id => { calls.push('server:faded:' + id); return { kind: 'ok', value: room }; },
    leave: async id => { calls.push('server:leave:' + id); return { kind: 'ok', value: undefined }; },
    report: async (id, input) => { calls.push(`server:report:${id}:${input.reportType}`); return { kind: 'ok', value: undefined }; },
    propose: async (id, input) => { calls.push(`server:propose:${id}:${input.clientId}:${input.place}:${input.replyTo ?? ''}:${input.editOf ?? ''}`); return { kind: 'ok', value: apptResult }; },
    accept: async (id, aid) => { calls.push(`server:accept:${id}:${aid}`); return { kind: 'ok', value: apptResult }; },
    decline: async (id, aid, input) => { calls.push(`server:decline:${id}:${aid}:${input.clientId}`); return { kind: 'ok', value: apptResult }; },
    cancel: async (id, aid) => { calls.push(`server:cancel:${id}:${aid}`); return { kind: 'ok', value: apptResult }; },
    newClientId: () => 'c1',
    ...overrides,
  };
  return { d, calls };
}

describe('예시 계정 — 지금 동작 그대로', () => {
  it('보내기·끝내기·끝났어요·나가기는 앱 안에서, 서버를 부르지 않는다', async () => {
    const { d, calls } = deps(false);
    expect(await sendRoomMessage('R1', '안녕하세요', undefined, d)).toBe('ok');
    await endRoomOn('R1', d);
    await reportFadedRoomOn('R1', d);
    await leaveRoomOn('R1', d);
    await refreshServerRooms(d);
    await refreshRoomMessages('R1', d);
    expect(calls).toEqual(['mock:send:R1:안녕하세요', 'mock:end:R1', 'mock:faded:R1', 'local:leave:R1']);
  });
});

describe('서버 계정', () => {
  it('대화방에 들어올 때 목록을 받은 뒤 메시지를 받는다 — 목록 전에 연 지난 대화도 기록을 받는다 (Codex 12-21)', async () => {
    const { d, calls } = deps(false);
    const state = d.state() as unknown as { serverRooms: boolean; showServerRooms: (v: RoomsDto) => void };
    d.usesServer = async () => true;
    const show = state.showServerRooms;
    state.showServerRooms = (v: RoomsDto) => { show(v); state.serverRooms = true; };
    await openServerRoom('R1', d);
    expect(calls).toEqual(['server:list', 'show:rooms:1', 'server:messages:R1:', 'show:messages:R1:s1:fetched']);
  });

  it('대화방 목록을 받아 놓는다', async () => {
    const { d, calls } = deps(true);
    await refreshServerRooms(d);
    expect(calls).toEqual(['server:list', 'show:rooms:1']);
  });

  it('목록을 받을 때 이 계정이 기기에 남긴 읽은 위치를 함께 넣는다 (리뷰 12-21)', async () => {
    const loadReads = vi.fn(async () => ({ R1: '2026-12-22T01:00:00.000Z' }));
    const { d, calls } = deps(true, { loadReads });
    await refreshServerRooms(d);
    expect(loadReads).toHaveBeenCalledWith('A');
    expect(calls).toEqual(['server:list', 'show:rooms:1:{"R1":"2026-12-22T01:00:00.000Z"}']);
  });

  it('메시지는 받기로 마지막에 받은 것 뒤부터 받는다 — 보내기로 붙은 내 메시지(b)·보내는 중 말풍선은 자리를 옮기지 않는다', async () => {
    // 상대가 a 뒤에 보낸 말이 내 b 보다 먼저 서버에 남았어도 놓치지 않는다 (최종 리뷰 #1)
    const { d, calls } = deps(true, {}, { R1: [{ id: 'a' }, { id: 'b' }, { id: 'c9', sending: true } as { id: string }] }, 'a');
    await refreshRoomMessages('R1', d);
    expect(calls).toEqual(['server:messages:R1:a', 'show:messages:R1:s1:fetched']);
  });

  it('열어 둔 대화방을 받다가 상대가 끝낸 것을 알면 대화방을 다시 받는다 (운영자 12-21)', async () => {
    const { d, calls } = deps(true, { messages: async () => ({ kind: 'ok', value: { messages: [], ended: { at: '2026-12-22T02:00:00.000Z', kind: 'them' }, appointments: [] } }) });
    await refreshRoomMessages('R1', d);
    expect(calls).toEqual(['server:list', 'show:rooms:1']);
  });

  it('이미 끝난 것으로 아는 대화방은 다시 받지 않는다', async () => {
    const { d, calls } = deps(true, { messages: async () => ({ kind: 'ok', value: { messages: [], ended: { at: '2026-12-22T02:00:00.000Z', kind: 'them' }, appointments: [] } }) });
    (d.state().connections[0] as { ended?: boolean }).ended = true;
    await refreshRoomMessages('R1', d);
    expect(calls).toEqual([]);
  });

  it('받지 못하면(차단 등으로 대화방이 없어짐) 대화방을 다시 받는다 — 로그인이 풀린 때는 빼고', async () => {
    const failed = deps(true, { messages: async () => ({ kind: 'failed', reason: 'failed' }) });
    await refreshRoomMessages('R1', failed.d);
    expect(failed.calls).toEqual(['server:list', 'show:rooms:1']);
    const login = deps(true, { messages: async () => ({ kind: 'failed', reason: 'login' }) });
    await refreshRoomMessages('R1', login.d);
    expect(login.calls).toEqual([]);
  });

  it('받기로 받은 적이 없으면 처음부터 받는다', async () => {
    const { d, calls } = deps(true, {}, { R1: [{ id: 'b' }] });
    await refreshRoomMessages('R1', d);
    expect(calls).toEqual(['server:messages:R1:', 'show:messages:R1:s1:fetched']);
  });

  it('보내면 보내는 중 말풍선을 두고, 서버가 준 메시지로 바꾼다', async () => {
    const { d, calls } = deps(true);
    expect(await sendRoomMessage('R1', '  안녕하세요 ', undefined, d)).toBe('ok');
    expect(calls).toEqual(['pending:R1:c1:안녕하세요', 'server:send:R1:c1:안녕하세요', 'show:messages:R1:s1']);
  });

  it('보내지 못하면 실패로 두고 이유를 돌려준다 — 다시 보내면 같은 보낼 번호', async () => {
    const { d, calls } = deps(true, { send: async (id, input) => { calls.push(`server:send:${id}:${input.clientId}`); return { kind: 'failed', reason: 'failed' }; } });
    expect(await sendRoomMessage('R1', '안녕하세요', undefined, d)).toBe('failed');
    expect(await sendRoomMessage('R1', '안녕하세요', 'c1', d)).toBe('failed');
    // 실패하면 대화방을 다시 받는다 — 상대가 끝낸 대화라면 화면이 끝남으로 바뀐다
    expect(calls).toEqual(['pending:R1:c1:안녕하세요', 'server:send:R1:c1', 'fail:R1:c1', 'server:list', 'show:rooms:1',
      'pending:R1:c1:안녕하세요', 'server:send:R1:c1', 'fail:R1:c1', 'server:list', 'show:rooms:1']);
  });

  it('빈 글은 보내지 않는다', async () => {
    const { d, calls } = deps(true);
    expect(await sendRoomMessage('R1', '   ', undefined, d)).toBe('ok');
    expect(calls).toEqual([]);
  });

  it('끝내기·끝났어요는 서버가 돌려준 대화방으로, 나가기는 서버에 남긴 뒤 이 기기에서도 지운다', async () => {
    const { d, calls } = deps(true);
    await endRoomOn('R1', d);
    await reportFadedRoomOn('R1', d);
    await leaveRoomOn('R1', d);
    expect(calls).toEqual(['server:end:R1', 'show:room:R1', 'server:faded:R1', 'show:room:R1', 'server:leave:R1', 'local:leave:R1']);
  });

  it('실패하면 화면을 바꾸지 않고 이유를 돌려주며 목록을 다시 받는다', async () => {
    const { d, calls } = deps(true, { end: async () => ({ kind: 'failed', reason: 'failed' }), leave: async () => ({ kind: 'failed', reason: 'tooFast' }) });
    expect(await endRoomOn('R1', d)).toBe('failed');
    expect(await leaveRoomOn('R1', d)).toBe('tooFast');
    expect(calls).toEqual(['server:list', 'show:rooms:1', 'server:list', 'show:rooms:1']);
  });

  it('신고는 서버에 남긴다', async () => {
    const { d, calls } = deps(true);
    expect(await reportRoomOn('R1', { reportType: 'harassment' }, d)).toBe('ok');
    expect(calls).toEqual(['server:report:R1:harassment']);
  });

  it('기다리는 사이 계정이 바뀌면 받은 것을 버린다', async () => {
    let account = 'A';
    const { d, calls } = deps(true, {
      currentAccount: async () => account,
      list: async () => { account = 'B'; return { kind: 'ok', value: { rooms: [room] } }; },
      messages: async () => { account = 'C'; return { kind: 'ok', value: { messages: [sent], ended: null, appointments: [] } }; },
      end: async () => { account = 'D'; return { kind: 'ok', value: room }; },
    });
    await refreshServerRooms(d);
    await refreshRoomMessages('R1', d);
    expect(await endRoomOn('R1', d)).toBe('login');
    expect(calls).toEqual([]);
  });

  it('늦게 온 목록은 더 새 목록·동작 뒤에 버린다', async () => {
    let release: (v: { kind: 'ok'; value: RoomsDto }) => void = () => undefined;
    const { d, calls } = deps(true, { list: () => new Promise(resolve => { release = resolve; }) });
    const slow = refreshServerRooms(d);
    await endRoomOn('R1', d);
    release({ kind: 'ok', value: { rooms: [] } });
    await slow;
    expect(calls).toEqual(['server:end:R1', 'show:room:R1']);
  });
});

describe('약속 — 서버 대화방이면 서버로, 예시 계정이면 앱 안에서 (약속과 만남 설계 7장)', () => {
  const details = { when: '2026-12-24T09:30:00.000Z', place: '카페' };

  it('예시 계정은 지금처럼 앱 안에서 보내고 답한다', async () => {
    const { d, calls } = deps(false);
    expect(await proposeOn('R1', '약속 제안', details, 'm1', d)).toBe('ok');
    await acceptOn('R1', 'm1', d);
    await declineOn('R1', 'm1', d);
    await cancelOn('R1', 'm1', d);
    expect(calls).toEqual(['mock:send:R1:약속 제안:카페:"m1"', 'mock:accept:R1:m1', 'mock:decline:R1:m1', 'mock:cancel:R1:m1']);
  });

  it('카드 메시지 번호를 약속 번호로 바꿔 보내고, 돌아온 메시지와 약속 목록을 붙인다', async () => {
    const { d, calls } = deps(true, {}, { R1: [{ id: 'm1', appointmentId: 'A1' }, { id: 'm2', appointmentId: 'A2' }] });
    expect(await proposeOn('R1', '약속 제안', details, 'm1', d)).toBe('ok');
    expect(await proposeOn('R1', '약속 제안', details, { editPendingId: 'm2' }, d)).toBe('ok');
    expect(await acceptOn('R1', 'm1', d)).toBe('ok');
    expect(await declineOn('R1', 'm1', d)).toBe('ok');
    expect(await cancelOn('R1', 'm1', d)).toBe('ok');
    expect(calls).toEqual([
      'server:propose:R1:c1:카페:A1:', 'show:messages:R1:n1', 'show:appointments:R1:A1=confirmed',
      'server:propose:R1:c1:카페::A2', 'show:messages:R1:n1', 'show:appointments:R1:A1=confirmed',
      'server:accept:R1:A1', 'show:messages:R1:n1', 'show:appointments:R1:A1=confirmed',
      'server:decline:R1:A1:c1', 'show:messages:R1:n1', 'show:appointments:R1:A1=confirmed',
      'server:cancel:R1:A1', 'show:messages:R1:n1', 'show:appointments:R1:A1=confirmed',
    ]);
  });

  it('다시 보낼 때는 처음 보낸 번호를 그대로 쓴다 — 응답만 잃은 요청이 카드를 두 장 만들지 않는다 (설계 6장, 새 눈 리뷰 2)', async () => {
    const { d, calls } = deps(true);
    await proposeOn('R1', '약속 제안', details, undefined, d, 'k1');
    await proposeOn('R1', '약속 제안', details, undefined, d, 'k1');
    expect(calls.filter(c => c.startsWith('server:propose'))).toEqual(['server:propose:R1:k1:카페::', 'server:propose:R1:k1:카페::']);
  });

  it('약속 번호를 모르는 카드면 서버를 부르지 않는다', async () => {
    const { d, calls } = deps(true, {}, { R1: [{ id: 'm1' }] });
    expect(await acceptOn('R1', 'm1', d)).toBe('failed');
    expect(calls).toEqual([]);
  });

  it('실패하면 화면을 바꾸지 않고 대화방을 다시 받는다 — 계정이 바뀐 뒤 온 답은 버린다', async () => {
    const failed = deps(true, { accept: async () => ({ kind: 'failed', reason: 'failed' }) }, { R1: [{ id: 'm1', appointmentId: 'A1' }] });
    expect(await acceptOn('R1', 'm1', failed.d)).toBe('failed');
    expect(failed.calls).toEqual(['server:list', 'show:rooms:1']);
    let account = 'A';
    const moved = deps(true, { currentAccount: async () => account, accept: async () => { account = 'B'; return { kind: 'ok', value: apptResult }; } }, { R1: [{ id: 'm1', appointmentId: 'A1' }] });
    expect(await acceptOn('R1', 'm1', moved.d)).toBe('login');
    expect(moved.calls).toEqual([]);
  });

  it('메시지를 받을 때 약속 목록도 씌운다', async () => {
    const { d, calls } = deps(true, { messages: async () => ({ kind: 'ok', value: { messages: [card], ended: null, appointments: [appt] } }) });
    await refreshRoomMessages('R1', d);
    expect(calls).toEqual(['show:messages:R1:n1:fetched', 'show:appointments:R1:A1=confirmed']);
  });
});
