import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { PERSON_CHAT_COPY, POLITE_END_NOTE, type PushMessage, type PushProvider, type PushSendResult } from '@prologue/shared';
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
