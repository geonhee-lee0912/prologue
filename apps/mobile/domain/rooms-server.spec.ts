import type { AppointmentDto, PersonMessageDto, RoomDto } from '@prologue/shared';
import { describe, expect, it } from 'vitest';
import { addPendingMessage, appendServerMessages, connectionFromServer, failPendingMessage, mergeServerRooms, mergeServerRoom, withoutConnection, withRoomPhotoBase, withServerAppointments, meetingAnswerFailure, withServerAttendance, withServerVisits } from './rooms-server';
import { canReviewVenue, hasServerVisit } from './venue-reviews';
import type { Connection, Meeting } from './types';

const room = (over: Partial<RoomDto> = {}): RoomDto => ({
  id: 'R1', name: '민준', photoUrl: 'https://api/letter-photos/t', connectedAt: '2026-12-22T00:00:00.000Z', ended: null, lastMessage: null, appointments: [], ...over,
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

  it('목록의 마지막 메시지를 대화에 넣는다 — 대화 목록에 최근 말과 안 읽은 표시가 보이게 (최종 리뷰 #2)', () => {
    let state = mergeServerRooms({ connections: [] }, [room({ lastMessage: msg('z', 'them', '2026-12-22T03:00:00.000Z') })]);
    expect(state.connections[0].messages.map(m => m.id)).toEqual(['z']);
    expect(state.connections[0].fetchedUpTo).toBeUndefined();
    state = mergeServerRoom(state, room({ lastMessage: msg('z', 'them', '2026-12-22T03:00:00.000Z') }));
    expect(state.connections[0].messages.map(m => m.id)).toEqual(['z']);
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

  it('받은 메시지는 시각 순서로 선다 — 내가 보낸 뒤 받은, 그보다 먼저 온 상대 메시지는 앞에 선다', () => {
    let state = appendServerMessages(base(), 'R1', [msg('s1', 'me', '2026-12-22T01:00:00.000Z', 'c1')]);
    state = appendServerMessages(state, 'R1', [msg('x', 'them', '2026-12-22T00:59:00.000Z'), msg('s1', 'me', '2026-12-22T01:00:00.000Z', 'c1')], true);
    expect(state.connections[0].messages.map(m => m.id)).toEqual(['x', 's1']);
  });

  it('받기로 받은 것만 받은 자리를 옮긴다 — 보내기 응답은 옮기지 않는다', () => {
    let state = appendServerMessages(base(), 'R1', [msg('x', 'them', '2026-12-22T00:59:00.000Z')], true);
    expect(state.connections[0].fetchedUpTo).toBe('x');
    state = appendServerMessages(state, 'R1', [msg('s1', 'me', '2026-12-22T01:00:00.000Z', 'c1')]);
    expect(state.connections[0].fetchedUpTo).toBe('x');
    state = mergeServerRooms(state, [room()]);
    expect(state.connections[0].fetchedUpTo).toBe('x');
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

describe('서버 약속 → 앱 약속 카드·만남 (약속과 만남 설계 7장)', () => {
  const when = '2026-12-24T09:30:00.000Z';
  const card = (id: string, from: 'me' | 'them', appointmentId: string, at: string): PersonMessageDto => ({ id, from, text: '약속 제안', at, kind: 'proposal', appointmentId });
  const appt = (over: Partial<AppointmentDto> & { id: string }): AppointmentDto => ({ from: 'them', when, place: '어니언 성수', status: 'pending', ...over });
  const withRoom = (messages: PersonMessageDto[]) => {
    const rooms = mergeServerRooms({ connections: [] }, [room()]);
    return { ...appendServerMessages(rooms, 'R1', messages), meetings: [] as Meeting[] };
  };

  it('상대 제안은 답을 기다리는 카드로, 안내는 시스템 줄로 보인다', () => {
    const state = withRoom([card('m1', 'them', 'A1', '2026-12-22T01:00:00.000Z'), { id: 'n1', from: 'them', text: '어니언 성수 약속이 확정됐어요', at: '2026-12-22T02:00:00.000Z', kind: 'notice', appointmentId: 'A1' }]);
    const next = withServerAppointments(state, 'R1', [appt({ id: 'A1', venueId: 'onion-seongsu' })]);
    const [proposal, notice] = next.connections[0].messages;
    expect(proposal).toMatchObject({ from: 'them', appointmentId: 'A1', meetingProposal: { when, place: '어니언 성수', venueId: 'onion-seongsu' } });
    expect(proposal.meetingProposal).not.toHaveProperty('status');
    expect(notice).toMatchObject({ from: 'system', text: '어니언 성수 약속이 확정됐어요' });
    expect(notice).not.toHaveProperty('appointmentId');
    expect(next.meetings).toEqual([]);
  });

  it('확정 약속은 만남 하나가 되고 내 참석 답만 따라온다 — 변경 제안의 답 대상은 메시지 번호로 바뀐다', () => {
    const state = withRoom([card('m1', 'me', 'A1', '2026-12-22T01:00:00.000Z'), card('m2', 'them', 'A2', '2026-12-22T03:00:00.000Z')]);
    const next = withServerAppointments(state, 'R1', [
      appt({ id: 'A1', from: 'me', status: 'confirmed', myAttendance: 'met', venueId: 'onion-seongsu' }),
      appt({ id: 'A2', replyTo: 'A1', revisionOf: 'A1', when: '2026-12-25T09:30:00.000Z' }),
    ]);
    expect(next.connections[0].messages[0].meetingProposal).toMatchObject({ status: 'confirmed' });
    expect(next.connections[0].messages[1].meetingProposal).toMatchObject({ replyTo: 'm1', revisionOf: 'm1' });
    expect(next.meetings).toEqual([{ proposalId: 'm1', reviewAppointmentId: 'A1', connectionId: 'R1', date: when, place: '어니언 성수', venueId: 'onion-seongsu', feedbackGiven: false, attendance: 'met' }]);
  });

  it('다시 받으면 상태가 바뀐 카드가 고쳐지고, 취소된 약속의 만남은 사라진다 — 이 기기에 남긴 후기 표시는 남긴다', () => {
    const state = withRoom([card('m1', 'them', 'A1', '2026-12-22T01:00:00.000Z')]);
    const confirmed = withServerAppointments(state, 'R1', [appt({ id: 'A1', status: 'confirmed' })]);
    const reviewed = { ...confirmed, meetings: confirmed.meetings.map(m => ({ ...m, feedbackGiven: true })) };
    expect(withServerAppointments(reviewed, 'R1', [appt({ id: 'A1', status: 'confirmed' })]).meetings[0].feedbackGiven).toBe(true);
    const cancelled = withServerAppointments(reviewed, 'R1', [appt({ id: 'A1', status: 'cancelled' })]);
    expect(cancelled.connections[0].messages[0].meetingProposal?.status).toBe('cancelled');
    expect(cancelled.meetings).toEqual([]);
  });

  it('다른 대화방의 만남은 건드리지 않는다', () => {
    const other: Meeting = { connectionId: 'R9', date: when, feedbackGiven: false };
    const state = { ...withRoom([]), meetings: [other] };
    expect(withServerAppointments(state, 'R1', []).meetings).toEqual([other]);
  });
});

describe('약속 카드 답이 실패했을 때 (약속과 만남 설계 9장, 새 눈 리뷰 3)', () => {
  const now = new Date('2026-12-22T00:00:00.000Z');
  const card = (status?: 'confirmed' | 'replaced'): import('./types').PersonMessage => ({ id: 'm1', from: 'them', text: '약속 제안', at: now.toISOString(),
    meetingProposal: { when: '2026-12-24T09:30:00.000Z', place: '카페', ...(status ? { status } : {}) } });
  it('성공이면 안내가 없다', () => expect(meetingAnswerFailure('ok', card(), now)).toBeNull());
  it('다시 받아 본 카드가 이미 정해졌으면 바뀐 약속이라고 알린다', () => expect(meetingAnswerFailure('failed', card('replaced'), now)).toBe('이미 바뀐 약속이에요.'));
  it('카드가 그대로면 다시 눌러 달라고 한다', () => expect(meetingAnswerFailure('failed', card(), now)).toBe('보내지 못했어요. 다시 눌러 주세요.'));
  it('로그인이 풀렸으면 그렇게 알린다', () => expect(meetingAnswerFailure('login', card(), now)).toBe('로그인이 풀렸어요. 다시 로그인해 주세요.'));
});

describe('갈피에게 답한 참석을 내 만남에 바로 남긴다 — 끝난 대화방의 만남도 (새 눈 리뷰 4)', () => {
  const meeting = (over: Partial<Meeting> = {}): Meeting => ({ connectionId: 'R1', date: '2026-12-20T09:00:00.000Z', feedbackGiven: false, reviewAppointmentId: 'A1', venueId: 'onion-seongsu', ...over });
  it('같은 약속 번호의 만남에만 답을 남긴다', () => {
    expect(withServerAttendance([meeting(), meeting({ reviewAppointmentId: 'A2' })], 'A1', 'met').map(m => m.attendance)).toEqual(['met', undefined]);
  });
  it('모르는 약속이면 그대로 둔다', () => {
    const meetings = [meeting()];
    expect(withServerAttendance(meetings, 'A9', 'met')).toBe(meetings);
  });
});

describe('서버의 내 장소 후기 자리 → 만남 (약속과 만남 리뷰 12-21)', () => {
  const visit = { appointmentId: 'A1', venueId: 'onion-seongsu', visitedAt: '2026-12-20T10:00:00.000Z' };

  it('목록에 없는 대화방(나감·차단)의 만남도 후기 줄이 열리는 만남이 된다 — 장소 이름·주소는 예시 장소에서', () => {
    const [made] = withServerVisits([], [visit]);
    expect(made).toEqual({ reviewAppointmentId: 'A1', connectionId: '', date: visit.visitedAt, place: '어니언 성수', address: '서울 성동구 아차산로9길 8', venueId: 'onion-seongsu', attendance: 'met', feedbackGiven: false });
    expect(hasServerVisit(made) && canReviewVenue(made, new Date('2026-12-21T00:00:00Z'))).toBe(true);
  });

  it('이미 있는 만남은 그대로 두고, 모르는 장소 번호는 넣지 않는다', () => {
    const known: Meeting = { connectionId: 'R1', date: visit.visitedAt, feedbackGiven: true, reviewAppointmentId: 'A1', venueId: 'onion-seongsu', place: '어니언 성수', attendance: 'met' };
    const meetings = [known];
    expect(withServerVisits(meetings, [visit, { ...visit, appointmentId: 'A2', venueId: 'gone' }])).toBe(meetings);
  });

  it('그 대화방이 다시 보이면 같은 약속의 만남 하나로 합쳐진다', () => {
    const fromVisit = withServerVisits([], [visit]);
    const rooms = mergeServerRooms({ connections: [] }, [room()]);
    const state = { ...appendServerMessages(rooms, 'R1', [{ id: 'm1', from: 'them', text: '약속 제안', at: '2026-12-19T01:00:00.000Z', kind: 'proposal', appointmentId: 'A1' }]), meetings: fromVisit };
    const next = withServerAppointments(state, 'R1', [{ id: 'A1', from: 'them', when: visit.visitedAt, place: '어니언 성수', venueId: 'onion-seongsu', status: 'confirmed', myAttendance: 'met' }]);
    expect(next.meetings).toHaveLength(1);
    expect(next.meetings[0]).toMatchObject({ reviewAppointmentId: 'A1', connectionId: 'R1', proposalId: 'm1', attendance: 'met' });
  });
});
