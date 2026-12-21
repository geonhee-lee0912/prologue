import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { PERSON_CHAT_COPY, POLICY, POLITE_END_NOTE, type PushMessage, type PushProvider, type PushSendResult } from '@prologue/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { GalpiAccessService } from '../galpi/access.service';
import { GalpiNotifier } from '../galpi/notifier';
import { FakePrisma } from '../galpi/testing/fake-prisma';
import { RoomsService } from './rooms.service';

const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const T0 = new Date('2026-12-22T00:00:00Z');
const at = (hours: number) => new Date(T0.getTime() + hours * HOUR);

beforeEach(() => {
  vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

class RecordingPush implements PushProvider {
  readonly sent: PushMessage[] = [];
  async send(message: PushMessage): Promise<PushSendResult> {
    this.sent.push(message);
    return { id: 'p', status: 'ok' };
  }
}

const config = { get: (name: string) => (name === 'SUPABASE_JWT_SECRET' ? 'test-secret' : undefined) } as unknown as ConfigService;

async function setup() {
  const db = new FakePrisma();
  db.addUser({ id: 'her-id', displayName: '지은', gender: 'female', targetGender: 'male', birthYear: 1995, region1: '서울 마포' });
  db.addUser({ id: 'him-id', displayName: '민준', gender: 'male', targetGender: 'female', birthYear: 1993, region1: '서울 성동' });
  for (const id of ['her-id', 'him-id']) {
    await db.galpiState.create({ data: { userId: id, firstMeetingAt: T0 } });
    await db.pushToken.upsert({ where: { userId: id }, create: { userId: id, token: `tok-${id}` }, update: {} });
  }
  await db.photo.create({ data: { userId: 'him-id', isMain: true, sortOrder: 0, storageKey: 'him-id/main.jpg', reviewStatus: 'approved' } });
  const intro = await db.introduction.create({
    data: { userAId: 'her-id', userBId: 'him-id', sentAt: at(-10), expiresAt: at(62), status: 'connected', connectedAt: T0 },
  });
  for (const userId of ['her-id', 'him-id']) {
    await db.introductionSide.create({ data: { introductionId: intro.id, userId, sharedAt: at(-5), answer: 'accept', answeredAt: at(-1) } });
  }
  const prisma = db as unknown as PrismaService;
  const push = new RecordingPush();
  const service = new RoomsService(prisma, new GalpiNotifier(prisma, push), push, new GalpiAccessService(prisma), config);
  const send = (userId: string, text: string, now: Date, clientId = `c-${now.getTime()}-${userId}`) => service.send(userId, intro.id, { clientId, text }, now);
  return { db, service, intro, push, send };
}

const introOf = (db: FakePrisma, id: string) => db.introductions.find((i) => i.id === id)!;

describe('대화방 목록과 메시지', () => {
  it('연결된 편지가 대화방이 된다 — 상대 이름·사진 표, 내부 ID 없음', async () => {
    const { service, intro } = await setup();
    const { rooms } = await service.list('her-id', at(1));
    expect(rooms).toHaveLength(1);
    expect(rooms[0]).toMatchObject({ id: intro.id, name: '민준', connectedAt: T0.toISOString(), ended: null, lastMessage: null });
    expect(rooms[0].photoUrl).toMatch(/^letter-photos\//);
    expect(JSON.stringify(rooms)).not.toContain('him-id');
  });

  it('연결 전 편지·남의 대화방은 찾을 수 없다', async () => {
    const { db, service, intro } = await setup();
    db.addUser({ id: 'other-id', displayName: '다른', gender: 'female', targetGender: 'male', birthYear: 1996 });
    await expect(service.messages('other-id', intro.id, undefined)).rejects.toMatchObject({ response: { code: 'LETTER_NOT_FOUND' } });
    introOf(db, intro.id).status = 'open';
    expect((await service.list('her-id', at(1))).rooms).toEqual([]);
    await expect(service.send('her-id', intro.id, { clientId: 'c1', text: '안녕하세요' }, at(1))).rejects.toMatchObject({ response: { code: 'LETTER_NOT_FOUND' } });
  });

  it('끝나지 않은 대화방의 받기에는 끝남이 없다', async () => {
    const { service, intro } = await setup();
    expect((await service.messages('her-id', intro.id, undefined)).ended).toBeNull();
  });

  it('메시지는 보낸 사람 기준 나/상대로, 어떤 번호 뒤의 것만 받을 수 있다', async () => {
    const { service, intro, send } = await setup();
    const first = await send('her-id', '안녕하세요', at(1));
    await send('him-id', '반가워요', at(2));
    const all = await service.messages('him-id', intro.id, undefined);
    expect(all.messages.map((m) => [m.from, m.text])).toEqual([['them', '안녕하세요'], ['me', '반가워요']]);
    const after = await service.messages('her-id', intro.id, first.id);
    expect(after.messages.map((m) => m.text)).toEqual(['반가워요']);
    expect(JSON.stringify(all)).not.toContain('her-id');
  });

  it('내 메시지에만 보낼 번호가 따라온다 — 앱이 보내는 중인 말풍선과 맞춘다', async () => {
    const { service, intro, send } = await setup();
    await send('her-id', '안녕하세요', at(1), 'mine-1');
    expect((await service.messages('her-id', intro.id, undefined)).messages[0].clientId).toBe('mine-1');
    expect((await service.messages('him-id', intro.id, undefined)).messages[0]).not.toHaveProperty('clientId');
  });

  it('같은 시각에 보내도 순서가 섞이지 않는다', async () => {
    const { service, intro, send } = await setup();
    await send('her-id', '하나', at(1), 'a1');
    await send('her-id', '둘', at(1), 'a2');
    const first = (await service.messages('her-id', intro.id, undefined)).messages[0];
    expect((await service.messages('her-id', intro.id, first.id)).messages.map((m) => m.text)).toEqual(['둘']);
  });
});

describe('대화방 응답의 약속 (약속과 만남 설계 7장)', () => {
  it('약속 목록이 따라오고, 내 참석 답만 보인다 — 상대 참석 답은 어디에도 없다', async () => {
    const { db, service, intro } = await setup();
    const appt = await db.appointment.create({
      data: { introductionId: intro.id, proposerId: 'him-id', clientId: 'p1', when: at(30), place: '어니언 성수', address: '서울 성동구', venueId: 'onion-seongsu', status: 'confirmed' },
    });
    await db.appointmentSide.create({ data: { appointmentId: appt.id, userId: 'her-id', attendance: 'met' } });
    await db.appointmentSide.create({ data: { appointmentId: appt.id, userId: 'him-id', attendance: 'noShow' } });
    await db.personMessage.create({ data: { introductionId: intro.id, senderId: 'him-id', body: '약속 제안', clientId: 'p1', createdAt: at(1), kind: 'proposal', appointmentId: appt.id } });

    const { rooms } = await service.list('her-id', at(2));
    const got = await service.messages('her-id', intro.id, undefined);
    const expected = { id: appt.id, from: 'them', when: at(30).toISOString(), place: '어니언 성수', address: '서울 성동구', venueId: 'onion-seongsu', status: 'confirmed', myAttendance: 'met' };
    expect(rooms[0].appointments).toEqual([expected]);
    expect(got.appointments).toEqual([expected]);
    expect(got.messages[0]).toMatchObject({ from: 'them', kind: 'proposal', appointmentId: appt.id });
    expect(JSON.stringify([rooms, got])).not.toContain('noShow');
    expect((await service.messages('him-id', intro.id, undefined)).appointments[0]).toMatchObject({ from: 'me', myAttendance: 'noShow' });
  });

  it('글 메시지에는 종류·약속 번호가 없다', async () => {
    const { service, intro, send } = await setup();
    await send('her-id', '안녕하세요', at(1));
    const [message] = (await service.messages('her-id', intro.id, undefined)).messages;
    expect(message).not.toHaveProperty('kind');
    expect(message).not.toHaveProperty('appointmentId');
  });
});

describe('보내기', () => {
  it('보내면 상대에게 이름·본문 없는 푸시가 간다', async () => {
    const { push, send, intro } = await setup();
    await send('her-id', '주말에 뭐 하세요?', at(1));
    expect(push.sent).toEqual([{ to: 'tok-him-id', title: PERSON_CHAT_COPY.pushTitle, body: PERSON_CHAT_COPY.pushBody, data: { screen: 'room', roomId: intro.id } }]);
  });

  it('같은 보낼 번호로 다시 보내면 한 통만 남고 푸시도 한 번', async () => {
    const { db, push, send } = await setup();
    const a = await send('her-id', '안녕하세요', at(1), 'same');
    const b = await send('her-id', '안녕하세요', at(1.1), 'same');
    expect(b).toEqual(a);
    expect(db.personMessages).toHaveLength(1);
    expect(push.sent).toHaveLength(1);
  });

  it('빈 글·1,000자 넘는 글은 받지 않는다', async () => {
    const { send, db } = await setup();
    await expect(send('her-id', '   ', at(1))).rejects.toMatchObject({ response: { code: 'VALIDATION_ERROR' } });
    await expect(send('her-id', '가'.repeat(1001), at(1))).rejects.toMatchObject({ response: { code: 'VALIDATION_ERROR' } });
    await send('her-id', '가'.repeat(1000), at(1));
    expect(db.personMessages).toHaveLength(1);
  });

  it('글에 적은 연락처는 가려서 저장한다', async () => {
    const { db, send } = await setup();
    const sent = await send('her-id', '제 번호는 010-1234-5678 이에요', at(1));
    expect(sent.text).not.toContain('5678');
    expect(db.personMessages[0].body).not.toContain('5678');
  });

  it('첫 메시지와 상대의 답으로 대화가 성립한다', async () => {
    const { db, intro, send } = await setup();
    await send('her-id', '안녕하세요', at(1));
    expect(introOf(db, intro.id)).toMatchObject({ firstMessageAt: at(1), firstMessageBy: 'her-id', outcome: null });
    await send('him-id', '반가워요', at(2));
    expect(introOf(db, intro.id)).toMatchObject({ outcome: 'established', outcomeAt: at(2) });
  });

  it('차단된 사이에는 목록·메시지·보내기가 모두 막힌다', async () => {
    const { db, service, intro, send } = await setup();
    await send('her-id', '안녕하세요', at(1));
    await db.block.create({ data: { blockerId: 'him-id', blockedId: 'her-id' } });
    expect((await service.list('her-id', at(2))).rooms).toEqual([]);
    await expect(service.messages('her-id', intro.id, undefined)).rejects.toMatchObject({ response: { code: 'LETTER_NOT_FOUND' } });
    await expect(send('her-id', '또', at(2))).rejects.toMatchObject({ response: { code: 'LETTER_NOT_FOUND' } });
  });
});

describe('정중히 끝내기', () => {
  it('두 사람 모두에게 끝나고, 상대 갈피 대화방에 갈피의 말과 푸시가 간다', async () => {
    const { db, service, intro, push, send } = await setup();
    await send('her-id', '안녕하세요', at(1));
    await send('him-id', '반가워요', at(2));
    push.sent.length = 0;
    const mine = await service.end('her-id', intro.id, at(3));
    expect(mine.ended).toEqual({ at: at(3).toISOString(), kind: 'me' });
    expect(mine.photoUrl).toBeNull();
    expect((await service.list('him-id', at(3))).rooms[0].ended).toEqual({ at: at(3).toISOString(), kind: 'them' });
    // 대화방을 열어 둔 채 몇 초마다 받는 쪽도 끝남을 안다 (운영자 12-21 "Add it")
    expect((await service.messages('him-id', intro.id, undefined)).ended).toEqual({ at: at(3).toISOString(), kind: 'them' });
    expect((await service.messages('her-id', intro.id, undefined)).ended).toEqual({ at: at(3).toISOString(), kind: 'me' });
    expect(db.galpiMessages.filter((m) => m.userId === 'him-id').map((m) => m.content)).toEqual([`지은 님이 ${POLITE_END_NOTE}`]);
    expect(db.galpiMessages.filter((m) => m.userId === 'her-id')).toEqual([]);
    expect(push.sent.map((p) => p.to)).toEqual(['tok-him-id']);
    // 잠금 화면에는 끝낸 사람의 이름 없이 (설계 4·9장 — 리뷰 12-21)
    expect(push.sent[0].body).toBe(PERSON_CHAT_COPY.endPushBody);
    expect(JSON.stringify(push.sent)).not.toContain('지은');
    expect(introOf(db, intro.id)).toMatchObject({ outcome: 'established', endReason: 'polite', endedBy: 'her-id' });
  });

  it('끝난 대화에는 보낼 수 없지만 지난 메시지는 읽을 수 있다', async () => {
    const { service, intro, send } = await setup();
    await send('her-id', '안녕하세요', at(1));
    await service.end('him-id', intro.id, at(2));
    await expect(send('her-id', '혹시', at(3))).rejects.toMatchObject({ response: { code: 'LETTER_CLOSED' } });
    expect((await service.messages('her-id', intro.id, undefined)).messages).toHaveLength(1);
  });

  it('결과 전에 끝내면 중간에 끝냄, 이 대화를 신고한 사람이 끝내면 따로 검토', async () => {
    const early = await setup();
    await early.service.end('her-id', early.intro.id, at(1));
    expect(introOf(early.db, early.intro.id).outcome).toBe('endedEarly');
    const reported = await setup();
    await reported.service.report('her-id', reported.intro.id, { reportType: 'rude_message' }, at(1));
    await reported.service.end('her-id', reported.intro.id, at(2));
    expect(introOf(reported.db, reported.intro.id).outcome).toBe('review');
  });

  it('이 대화를 신고한 사람이 끝내면 갈피의 말은 가지 않고, 상대에게는 까닭 없이 끝남만 보인다', async () => {
    const { db, service, intro, push } = await setup();
    await service.report('her-id', intro.id, { reportType: 'harassment' }, at(1));
    const mine = await service.end('her-id', intro.id, at(2));
    expect(mine.ended?.kind).toBe('me');
    expect((await service.list('him-id', at(2))).rooms[0].ended?.kind).toBe('closed');
    expect(db.galpiMessages.filter((m) => m.userId === 'him-id')).toEqual([]);
    expect(push.sent).toEqual([]);
  });

  it('기한이 지난 뒤 끝내면 기한 결과가 남는다', async () => {
    const { db, service, intro } = await setup();
    await service.end('her-id', intro.id, at(50));
    expect(introOf(db, intro.id)).toMatchObject({ outcome: 'noGreeting', outcomeAt: at(48) });
  });

  it('두 번 끝내도 갈피의 말은 한 번', async () => {
    const { db, service, intro } = await setup();
    await service.end('her-id', intro.id, at(1));
    await service.end('her-id', intro.id, at(2));
    expect(db.galpiMessages.filter((m) => m.userId === 'him-id')).toHaveLength(1);
  });
});

describe('끝났어요 알리기', () => {
  async function established() {
    const ctx = await setup();
    await ctx.send('her-id', '안녕하세요', at(1));
    await ctx.send('him-id', '반가워요', at(2));
    await ctx.send('her-id', '주말 어때요?', at(3));
    return ctx;
  }

  it('성립 뒤 내 말에 2일 답이 없으면 알릴 수 있고, 상대에게는 까닭 없이 끝남만 보인다', async () => {
    const { db, service, intro, push } = await established();
    push.sent.length = 0;
    const mine = await service.faded('her-id', intro.id, new Date(at(3).getTime() + 2 * DAY));
    expect(mine.ended?.kind).toBe('faded');
    expect((await service.list('him-id', at(60))).rooms[0].ended?.kind).toBe('closed');
    expect(db.galpiMessages.filter((m) => m.userId === 'him-id')).toEqual([]);
    expect(push.sent).toEqual([]);
    expect(introOf(db, intro.id)).toMatchObject({ outcome: 'established', endReason: 'faded', endedBy: 'her-id' });
  });

  it('2일 전·마지막 말이 상대 것·성립 전이면 알릴 수 없다', async () => {
    const { service, intro } = await established();
    await expect(service.faded('her-id', intro.id, at(40))).rejects.toMatchObject({ response: { code: 'VALIDATION_ERROR' } });
    await expect(service.faded('him-id', intro.id, at(100))).rejects.toMatchObject({ response: { code: 'VALIDATION_ERROR' } });
    const fresh = await setup();
    await fresh.send('her-id', '안녕하세요', at(1));
    await expect(fresh.service.faded('her-id', fresh.intro.id, at(30))).rejects.toMatchObject({ response: { code: 'VALIDATION_ERROR' } });
  });
});

describe('나가기', () => {
  it('끝난 대화에서 나가면 내 목록·읽기에서만 빠진다', async () => {
    const { service, intro, send } = await setup();
    await send('her-id', '안녕하세요', at(1));
    await service.end('her-id', intro.id, at(2));
    await service.leave('her-id', intro.id, at(3));
    expect((await service.list('her-id', at(3))).rooms).toEqual([]);
    await expect(service.messages('her-id', intro.id, undefined)).rejects.toMatchObject({ response: { code: 'LETTER_NOT_FOUND' } });
    expect((await service.list('him-id', at(3))).rooms).toHaveLength(1);
    expect((await service.messages('him-id', intro.id, undefined)).messages).toHaveLength(1);
  });

  it('끝나지 않은 대화에서는 나갈 수 없다', async () => {
    const { service, intro } = await setup();
    await expect(service.leave('her-id', intro.id, at(1))).rejects.toMatchObject({ response: { code: 'VALIDATION_ERROR' } });
  });
});

describe('신고', () => {
  it('상대를 서버가 찾아 편지 번호와 함께 남기고, 대화는 끝나지 않는다', async () => {
    const { db, service, intro } = await setup();
    await service.report('her-id', intro.id, { reportType: 'harassment', description: '무서웠어요' }, at(1));
    expect(db.reports).toHaveLength(1);
    expect(db.reports[0]).toMatchObject({ reporterId: 'her-id', targetUserId: 'him-id', reportType: 'harassment', description: '무서웠어요', introductionId: intro.id });
    expect((await service.list('her-id', at(1))).rooms[0].ended).toBeNull();
  });

  it('이 기능 전에 연결된 대화방도 첫 답장 기한을 판정한다 — 기한 뒤 답은 성립이 아니다 (Codex 12-21)', async () => {
    const { db, intro, send } = await setup();
    introOf(db, intro.id).connectedAt = null;
    await send('her-id', '안녕하세요', at(1));
    await send('him-id', '늦었어요', at(50));
    expect(introOf(db, intro.id)).toMatchObject({ outcome: 'noReply', outcomeAt: at(49) });
  });

  it('이 기능 전에 연결된 대화방(서로 수락한 시각 없음)도 신고할 수 있다', async () => {
    const { db, service, intro } = await setup();
    introOf(db, intro.id).connectedAt = null;
    expect((await service.list('her-id', at(1))).rooms).toHaveLength(1);
    await service.report('her-id', intro.id, { reportType: 'other' }, at(1));
    expect(db.reports).toHaveLength(1);
  });

  it('차단한 뒤에도 신고할 수 있고, 남의 대화방은 신고할 수 없다', async () => {
    const { db, service, intro } = await setup();
    await db.block.create({ data: { blockerId: 'her-id', blockedId: 'him-id' } });
    await service.report('her-id', intro.id, { reportType: 'other' }, at(1));
    db.addUser({ id: 'other-id', displayName: '다른', gender: 'female', targetGender: 'male', birthYear: 1996 });
    await expect(service.report('other-id', intro.id, { reportType: 'other' }, at(1))).rejects.toMatchObject({ response: { code: 'LETTER_NOT_FOUND' } });
    expect(db.reports).toHaveLength(1);
  });
});

describe('약속 — 보내기·고치기·수락·거절·취소 (약속과 만남 설계 6장)', () => {
  const venue = { place: '어니언 성수', address: '서울 성동구 아차산로9길 8', venueId: 'onion-seongsu' };
  async function withAppointments() {
    const base = await setup();
    const propose = (userId: string, now: Date, input: Partial<{ clientId: string; when: string; place: string; address: string; venueId: string; replyTo: string; editOf: string }> = {}) =>
      base.service.propose(userId, base.intro.id, { clientId: `p-${now.getTime()}-${userId}`, when: at(30).toISOString(), ...venue, ...input }, now);
    return { ...base, propose };
  }
  const apptOf = (db: FakePrisma, id: string) => db.appointments.find((a) => a.id === id)!;

  it('제안하면 카드 한 장이 남고 상대에게 푸시 한 번 — 카드 글은 날짜·장소 요약', async () => {
    const { db, push, propose } = await withAppointments();
    const result = await propose('her-id', at(1));
    expect(result.messages).toHaveLength(1);
    expect(result.messages[0]).toMatchObject({ from: 'me', kind: 'proposal', appointmentId: result.appointments[0].id });
    expect(result.messages[0].text).toMatch(/^약속 제안 · 12월 23일 .+ · 어니언 성수$/);
    expect(result.appointments).toEqual([{ id: expect.any(String), from: 'me', when: at(30).toISOString(), ...venue, status: 'pending' }]);
    expect(push.sent).toHaveLength(1);
    expect(db.appointments[0]).toMatchObject({ proposerId: 'her-id', status: 'pending' });
  });

  it('장소·주소의 연락처는 가리고, 길이·장소 번호·지난 시각은 거절한다', async () => {
    const { db, propose } = await withAppointments();
    const sent = await propose('her-id', at(1), { place: '카페 010-1234-5678', venueId: undefined, address: undefined });
    expect(sent.appointments[0].place).not.toContain('5678');
    expect(sent.messages[0].text).not.toContain('5678');
    const bad = { response: { code: 'VALIDATION_ERROR' } };
    await expect(propose('her-id', at(2), { place: '가'.repeat(61) })).rejects.toMatchObject(bad);
    await expect(propose('her-id', at(2), { place: '   ' })).rejects.toMatchObject(bad);
    await expect(propose('her-id', at(2), { address: '가'.repeat(121) })).rejects.toMatchObject(bad);
    await expect(propose('her-id', at(2), { venueId: 'made-up' })).rejects.toMatchObject(bad);
    await expect(propose('her-id', at(2), { when: at(1).toISOString() })).rejects.toMatchObject(bad);
    await expect(propose('her-id', at(2), { when: 'not-a-date' })).rejects.toMatchObject(bad);
    expect(db.appointments).toHaveLength(1);
  });

  it('예시 장소 번호는 그 장소의 이름·주소와 함께일 때만 — 다른 곳에 번호를 붙이면 거절한다 (리뷰 12-21)', async () => {
    const { db, propose } = await withAppointments();
    const bad = { response: { code: 'VALIDATION_ERROR' } };
    await expect(propose('her-id', at(1), { place: '집 앞' })).rejects.toMatchObject(bad);
    await expect(propose('her-id', at(1), { address: '서울 마포구 어딘가 1' })).rejects.toMatchObject(bad);
    expect(db.appointments).toEqual([]);
    const sent = await propose('her-id', at(2), { address: undefined });
    expect(sent.appointments[0]).toMatchObject(venue);
  });

  it('같은 보낼 번호로 다시 보내면 카드 한 장·같은 응답, 다른 대화방의 번호면 거절', async () => {
    const { db, push, propose, service } = await withAppointments();
    const a = await propose('her-id', at(1), { clientId: 'same' });
    const b = await propose('her-id', at(1.1), { clientId: 'same' });
    expect(b).toEqual(a);
    expect(db.appointments).toHaveLength(1);
    expect(db.personMessages).toHaveLength(1);
    expect(push.sent).toHaveLength(1);
    db.addUser({ id: 'third-id', displayName: '서준', gender: 'male' });
    const other = await db.introduction.create({ data: { userAId: 'her-id', userBId: 'third-id', sentAt: at(-10), expiresAt: at(62), status: 'connected', connectedAt: T0 } });
    for (const userId of ['her-id', 'third-id']) await db.introductionSide.create({ data: { introductionId: other.id, userId, answer: 'accept', answeredAt: at(-1) } });
    await expect(service.propose('her-id', other.id, { clientId: 'same', when: at(30).toISOString(), place: '카페' }, at(2))).rejects.toMatchObject({ response: { code: 'VALIDATION_ERROR' } });
  });

  it('내 답 기다리는 카드만 고칠 수 있고, 고치면 이전 카드는 이전 제안이 된다', async () => {
    const { db, propose } = await withAppointments();
    const first = (await propose('her-id', at(1))).appointments[0];
    const edited = await propose('her-id', at(2), { editOf: first.id, when: at(31).toISOString() });
    expect(apptOf(db, first.id).status).toBe('replaced');
    expect(edited.appointments.map((a) => a.status)).toEqual(['replaced', 'pending']);
    await expect(propose('him-id', at(3), { editOf: edited.appointments[1].id, when: at(32).toISOString() })).rejects.toMatchObject({ response: { code: 'APPOINTMENT_CHANGED' } });
  });

  it('상대 카드를 수락하면 확정 안내가 남고 두 사람 몫의 참석 자리가 생긴다 — 내 카드는 수락할 수 없다', async () => {
    const { db, push, service, intro, propose } = await withAppointments();
    const card = (await propose('her-id', at(1))).appointments[0];
    await expect(service.acceptAppointment('her-id', intro.id, card.id, at(2))).rejects.toMatchObject({ response: { code: 'APPOINTMENT_CHANGED' } });
    const result = await service.acceptAppointment('him-id', intro.id, card.id, at(2));
    expect(result.messages).toEqual([expect.objectContaining({ from: 'me', kind: 'notice', text: '어니언 성수 약속이 확정됐어요', appointmentId: card.id })]);
    expect(result.appointments[0]).toMatchObject({ status: 'confirmed', from: 'them' });
    expect(db.appointmentSides.map((s) => s.userId).sort()).toEqual(['her-id', 'him-id']);
    expect(push.sent.map((p) => p.to)).toEqual(['tok-him-id', 'tok-her-id']);
    const seen = await service.messages('her-id', intro.id, undefined);
    expect(seen.messages[1]).toMatchObject({ from: 'them', kind: 'notice' });
  });

  it('같은 카드를 두 번 수락하면 한 번만 정해지고, 수락 뒤의 고치기는 이미 바뀐 약속', async () => {
    const { db, service, intro, propose } = await withAppointments();
    const card = (await propose('her-id', at(1))).appointments[0];
    await service.acceptAppointment('him-id', intro.id, card.id, at(2));
    await expect(service.acceptAppointment('him-id', intro.id, card.id, at(2))).rejects.toMatchObject({ response: { code: 'APPOINTMENT_CHANGED' } });
    await expect(propose('her-id', at(2), { editOf: card.id, when: at(31).toISOString() })).rejects.toMatchObject({ response: { code: 'APPOINTMENT_CHANGED' } });
    expect(db.personMessages.filter((m) => m.kind === 'notice')).toHaveLength(1);
    expect(db.appointmentSides).toHaveLength(2);
  });

  it('확정 약속의 변경 제안을 수락하면 원래 약속은 이전 제안이 되고 바뀐 점을 알린다', async () => {
    const { db, service, intro, propose } = await withAppointments();
    const card = (await propose('her-id', at(1))).appointments[0];
    await service.acceptAppointment('him-id', intro.id, card.id, at(2));
    const change = (await propose('him-id', at(3), { replyTo: card.id, when: new Date(at(30).getTime() + 30 * 60_000).toISOString() })).appointments[1];
    expect(change).toMatchObject({ revisionOf: card.id, replyTo: card.id, status: 'pending' });
    expect(apptOf(db, card.id).status).toBe('confirmed');
    const result = await service.acceptAppointment('her-id', intro.id, change.id, at(4));
    expect(apptOf(db, card.id).status).toBe('replaced');
    expect(result.messages[0].text).toBe('약속 시간이 오후 3시에서 3시 30분으로 변경됐어요');
  });

  it('받은 카드를 거절하면 거절 문장이 글로 남아 첫인사로 센다 — 카드만 오간 대화는 성립 전', async () => {
    const { db, service, intro, propose } = await withAppointments();
    const card = (await propose('her-id', at(1))).appointments[0];
    expect(introOf(db, intro.id).firstMessageAt).toBeNull();
    const result = await service.declineAppointment('him-id', intro.id, card.id, { clientId: 'd1' }, at(2));
    expect(result.messages).toEqual([expect.objectContaining({ from: 'me', text: '조금 더 이야기하고 싶어요', clientId: 'd1' })]);
    expect(result.messages[0]).not.toHaveProperty('kind');
    expect(apptOf(db, card.id).status).toBe('declined');
    expect(introOf(db, intro.id)).toMatchObject({ firstMessageAt: at(2), firstMessageBy: 'him-id' });
    const again = await service.declineAppointment('him-id', intro.id, card.id, { clientId: 'd1' }, at(2.1));
    expect(again.messages).toEqual(result.messages);
  });

  it('확정 약속은 둘 중 누구나 취소하고, 그 변경 제안도 함께 취소된다', async () => {
    const { db, push, service, intro, propose } = await withAppointments();
    const card = (await propose('her-id', at(1))).appointments[0];
    await service.acceptAppointment('him-id', intro.id, card.id, at(2));
    const change = (await propose('him-id', at(3), { replyTo: card.id, when: at(33).toISOString() })).appointments[1];
    push.sent.length = 0;
    const result = await service.cancelAppointment('her-id', intro.id, card.id, at(4));
    expect([apptOf(db, card.id).status, apptOf(db, change.id).status]).toEqual(['cancelled', 'cancelled']);
    expect(result.messages[0]).toMatchObject({ kind: 'notice', text: '어니언 성수 약속이 취소됐어요' });
    expect(push.sent).toHaveLength(1);
    await expect(service.cancelAppointment('her-id', intro.id, card.id, at(5))).rejects.toMatchObject({ response: { code: 'APPOINTMENT_CHANGED' } });
  });

  it('끝난 대화방에서는 약속을 보내거나 답할 수 없다', async () => {
    const { service, intro, propose } = await withAppointments();
    const card = (await propose('her-id', at(1))).appointments[0];
    await service.end('her-id', intro.id, at(2));
    await expect(propose('her-id', at(3))).rejects.toMatchObject({ response: { code: 'LETTER_CLOSED' } });
    await expect(service.acceptAppointment('him-id', intro.id, card.id, at(3))).rejects.toMatchObject({ response: { code: 'LETTER_CLOSED' } });
  });

  it('끝났어요 알리기 — 내 마지막 말 뒤에 상대의 안내만 있으면 여전히 알릴 수 있다', async () => {
    const { service, intro, send, propose } = await withAppointments();
    await send('him-id', '안녕하세요', at(1));
    await send('her-id', '반가워요', at(2));
    const card = (await propose('her-id', at(3))).appointments[0];
    await service.acceptAppointment('him-id', intro.id, card.id, at(4));
    const room = await service.faded('her-id', intro.id, new Date(at(4).getTime() + POLICY.conduct.fadeNoticeDays * DAY));
    expect(room.ended?.kind).toBe('faded');
  });
});

describe('끝나면 앞으로의 약속도 취소 (약속과 만남 설계 6장)', () => {
  async function seeded(ctx: Awaited<ReturnType<typeof setup>>) {
    const mk = (clientId: string, when: Date, status: string) =>
      ctx.db.appointment.create({ data: { introductionId: ctx.intro.id, proposerId: 'her-id', clientId, when, place: '카페', status } });
    return { past: await mk('a', at(1), 'confirmed'), future: await mk('b', at(80), 'confirmed'), open: await mk('c', at(90), 'pending'), declined: await mk('d', at(90), 'declined') };
  }
  const statuses = (db: FakePrisma) => db.appointments.map((a) => `${a.clientId}:${a.status}`);

  it('정중히 끝내면 지난 약속만 남고 앞으로의 확정 약속·답 기다리는 제안은 취소된다 — 안내 줄은 없다', async () => {
    const ctx = await setup();
    await seeded(ctx);
    await ctx.service.end('her-id', ctx.intro.id, at(5));
    expect(statuses(ctx.db)).toEqual(['a:confirmed', 'b:cancelled', 'c:cancelled', 'd:declined']);
    expect(ctx.db.personMessages.filter((m) => m.kind === 'notice')).toEqual([]);
  });

  it('끝났어요 알리기도 앞으로의 약속을 취소한다', async () => {
    const ctx = await setup();
    await ctx.send('her-id', '안녕하세요', at(1));
    await ctx.send('him-id', '반가워요', at(2));
    await ctx.send('her-id', '주말 어때요?', at(3));
    await seeded(ctx);
    await ctx.service.faded('her-id', ctx.intro.id, new Date(at(3).getTime() + 2 * DAY));
    expect(statuses(ctx.db)).toEqual(['a:confirmed', 'b:cancelled', 'c:cancelled', 'd:declined']);
  });
});
