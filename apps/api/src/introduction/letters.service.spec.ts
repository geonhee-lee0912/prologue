import { Logger } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { GALPI_COPY, type PhotoStorage, type PushMessage, type PushProvider, type PushSendResult } from '@prologue/shared';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { GalpiAccessService } from '../galpi/access.service';
import { GalpiNotifier } from '../galpi/notifier';
import { FakePrisma } from '../galpi/testing/fake-prisma';
import { ConductService } from './conduct.service';
import { LettersService } from './letters.service';

const HOUR = 3_600_000;
const SENT = new Date('2026-12-21T05:00:00Z');
const NOW = new Date(SENT.getTime() + 2 * HOUR);
const EXPIRES = new Date(SENT.getTime() + 72 * HOUR);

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

// 실제 저장 경로처럼 사용자 내부 ID 로 시작한다 — 서명 주소에는 이 경로가 그대로 들어간다
const files: Record<string, string> = { 'him-id/main.jpg': 'MAIN', 'him-id/second.jpg': 'SECOND' };
const storage = {
  viewUrl: async (key: string) => `https://signed.example/object/sign/photos/${key}?token=t`,
  read: async (key: string) => (files[key] ? { bytes: Buffer.from(files[key]), contentType: 'image/jpeg' } : null),
} as unknown as PhotoStorage;
const config = { get: (name: string) => (name === 'SUPABASE_JWT_SECRET' ? 'test-secret' : undefined) } as unknown as ConfigService;

async function setup() {
  const db = new FakePrisma();
  db.addUser({ id: 'her-id', displayName: '지은', gender: 'female', targetGender: 'male', birthYear: 1995, region1: '서울 마포' });
  db.addUser({ id: 'him-id', displayName: '민준', gender: 'male', targetGender: 'female', birthYear: 1993, region1: '서울 성동' });
  for (const id of ['her-id', 'him-id']) {
    await db.galpiState.create({ data: { userId: id, firstMeetingAt: SENT } });
    await db.pushToken.upsert({ where: { userId: id }, create: { userId: id, token: `tok-${id}` }, update: {} });
  }
  await db.photo.create({ data: { userId: 'him-id', isMain: true, sortOrder: 0, storageKey: 'him-id/main.jpg', reviewStatus: 'approved' } });
  await db.photo.create({ data: { userId: 'him-id', sortOrder: 1, storageKey: 'him-id/rejected.jpg', reviewStatus: 'rejected' } });
  await db.photo.create({ data: { userId: 'him-id', sortOrder: 2, storageKey: 'him-id/second.jpg', reviewStatus: 'pending' } });
  await db.profileFact.upsert({ where: { userId_key: { userId: 'him-id', key: 'smoking' } }, create: { userId: 'him-id', key: 'smoking', value: 'no' }, update: {} });
  await db.profileFact.upsert({ where: { userId_key: { userId: 'him-id', key: 'company' } }, create: { userId: 'him-id', key: 'company', value: '프롤로그', letterAllowed: false }, update: {} });
  await db.profileFact.upsert({ where: { userId_key: { userId: 'him-id', key: 'housing' } }, create: { userId: 'him-id', key: 'housing', value: '자가', letterAllowed: true }, update: {} });
  const intro = await db.introduction.create({ data: { userAId: 'her-id', userBId: 'him-id', sentAt: SENT, expiresAt: EXPIRES } });
  await db.introductionSide.create({
    data: { introductionId: intro.id, userId: 'her-id', why: '그녀에게 보이는 이유', offPreference: '조금 다른 점', groundClaimIds: ['claim-her'], stories: [{ id: 's1', text: '주말마다 빵을 구워요', state: 'suggested' }] },
  });
  await db.introductionSide.create({
    data: { introductionId: intro.id, userId: 'him-id', why: '그에게 보이는 이유', groundClaimIds: ['claim-him'], stories: [{ id: 's1', text: '한강을 자주 걸어요', state: 'approved' }, { id: 's2', text: '뺀 이야기', state: 'omitted' }] },
  });
  const prisma = db as unknown as PrismaService;
  const push = new RecordingPush();
  const notifier = new GalpiNotifier(prisma, push);
  const service = new LettersService(prisma, notifier, storage, new GalpiAccessService(prisma), config, new ConductService(prisma, notifier));
  return { db, service, intro, push };
}

const linesOf = (db: FakePrisma, userId: string) => db.galpiMessages.filter((m) => m.userId === userId);

describe('편지 읽기', () => {
  it('내 편지 목록에는 상대 내부 ID·근거·점수·넘긴 이유·상대에게 보이는 이유가 없다', async () => {
    const { service, intro } = await setup();
    await service.share('her-id', intro.id, NOW);
    await service.share('him-id', intro.id, NOW);
    const json = JSON.stringify(await service.list('her-id', NOW));
    expect(json).not.toContain('him-id');
    expect(json).not.toContain('main.jpg');
    expect(json).not.toContain('claim-');
    expect(json).not.toContain('그에게 보이는 이유');
    expect(json).toContain('그녀에게 보이는 이유');
  });

  it('둘 다 공개를 허락하기 전에는 상대 이름·사진이 없다', async () => {
    const { service, intro } = await setup();
    const [letter] = (await service.share('her-id', intro.id, NOW).then(() => service.list('her-id', NOW))).letters;
    expect(letter).toMatchObject({ id: intro.id, status: 'open', mySharing: true, partnerSharing: false, partner: null, why: '그녀에게 보이는 이유', offPreference: '조금 다른 점' });
    expect(letter.expiresAt).toBe(EXPIRES.toISOString());
  });

  it('둘 다 허락하면 상대 편지가 열린다 — 거절된 사진·허락 안 한 조건·담지 않은 이야기는 빠진다', async () => {
    const { service, intro } = await setup();
    await service.share('her-id', intro.id, NOW);
    const letter = await service.share('him-id', intro.id, NOW).then(() => service.list('her-id', NOW)).then((r) => r.letters[0]);
    expect(letter.partner).toEqual({
      name: '민준',
      age: 33,
      area: '서울 성동',
      photoUrls: [expect.stringMatching(/^letter-photos\/[\w-]+\.[\w-]+$/), expect.stringMatching(/^letter-photos\//)],
      practical: ['흡연: 비흡연'],
      badges: ['신원 인증'],
      allowedConditions: ['주거 형태: 자가'],
      stories: ['한강을 자주 걸어요'],
      leadWithStory: false,
    });
  });

  it('상대가 자기소개에 적은 연락처는 지우고 보낸다 — 연락처는 서로 동의 전까지 어떤 응답에도 없다', async () => {
    const { service, db, intro } = await setup();
    await db.profileFact.upsert({ where: { userId_key: { userId: 'him-id', key: 'self_introduction' } },
      create: { userId: 'him-id', key: 'self_introduction', value: '산책 좋아해요 010-1234-5678 로 연락 주세요' }, update: {} });
    await service.share('her-id', intro.id, NOW);
    const letter = await service.share('him-id', intro.id, NOW).then(() => service.list('her-id', NOW)).then((r) => r.letters[0]);
    const lines = letter.partner!.practical.join('\n');
    expect(lines).toContain('산책 좋아해요');
    expect(lines).not.toContain('1234-5678');
  });

  it('사진 표로 상대 사진을 차례대로 받는다', async () => {
    const { service, intro } = await setup();
    await service.share('her-id', intro.id, NOW);
    const [first, second] = (await service.share('him-id', intro.id, NOW).then(() => service.list('her-id', NOW))).letters[0].partner!.photoUrls;
    const token = (url: string) => url.replace('letter-photos/', '');
    expect((await service.photo(token(first), NOW)).bytes.toString()).toBe('MAIN');
    expect((await service.photo(token(second), NOW)).bytes.toString()).toBe('SECOND');
  });

  it('대표 사진이 첫 장이다 — 대표를 바꿔도 순서 칸은 그대로라도', async () => {
    const { db, service, intro } = await setup();
    for (const p of db.photos) p.isMain = p.storageKey === 'him-id/second.jpg';
    await service.share('her-id', intro.id, NOW);
    const [first, second] = (await service.share('him-id', intro.id, NOW).then(() => service.list('her-id', NOW))).letters[0].partner!.photoUrls;
    const token = (url: string) => url.replace('letter-photos/', '');
    expect((await service.photo(token(first), NOW)).bytes.toString()).toBe('SECOND');
    expect((await service.photo(token(second), NOW)).bytes.toString()).toBe('MAIN');
  });

  it('편지가 닫히면 사진 표로도 사진을 받을 수 없다', async () => {
    const { service, intro } = await setup();
    await service.share('her-id', intro.id, NOW);
    const [first] = (await service.share('him-id', intro.id, NOW).then(() => service.list('her-id', NOW))).letters[0].partner!.photoUrls;
    await service.answer('him-id', intro.id, { answer: 'pass' }, NOW);
    await expect(service.photo(first.replace('letter-photos/', ''), NOW)).rejects.toMatchObject({ response: { code: 'LETTER_NOT_FOUND' } });
  });

  it('고친 사진 표는 받을 수 없다', async () => {
    const { service } = await setup();
    await expect(service.photo('abc.def', NOW)).rejects.toMatchObject({ response: { code: 'LETTER_NOT_FOUND' } });
  });

  it('남의 편지 ID 는 찾을 수 없다', async () => {
    const { service, db, intro } = await setup();
    db.addUser({ id: 'other-id' });
    await expect(service.share('other-id', intro.id, NOW)).rejects.toMatchObject({ response: { code: 'LETTER_NOT_FOUND' } });
  });
});

describe('차단·탈퇴·정지', () => {
  async function opened() {
    const env = await setup();
    await env.service.share('her-id', env.intro.id, NOW);
    await env.service.share('him-id', env.intro.id, NOW);
    const [first] = (await env.service.list('her-id', NOW)).letters[0].partner!.photoUrls;
    return { ...env, token: first.replace('letter-photos/', '') };
  }
  const cases: [string, (db: FakePrisma) => Promise<unknown>][] = [
    ['내가 차단하면', (db) => db.block.create({ data: { blockerId: 'her-id', blockedId: 'him-id' } })],
    ['상대가 차단하면', (db) => db.block.create({ data: { blockerId: 'him-id', blockedId: 'her-id' } })],
    ['상대가 탈퇴하면', (db) => db.user.update({ where: { id: 'him-id' }, data: { status: 'withdrawn' } })],
    ['상대가 정지되면', (db) => db.user.update({ where: { id: 'him-id' }, data: { status: 'suspended' } })],
  ];

  it.each(cases)('%s 편지는 닫힌 것으로 보이고 상대 프로필·사진·이유가 사라진다', async (_, cut) => {
    const { db, service, token } = await opened();
    await cut(db);
    const [letter] = (await service.list('her-id', NOW)).letters;
    expect(letter).toMatchObject({ status: 'expired', partner: null, why: null, offPreference: null, myStories: [] });
    await expect(service.photo(token, NOW)).rejects.toMatchObject({ response: { code: 'LETTER_NOT_FOUND' } });
  });

  it.each(cases)('%s 수락·공개 허락·이야기 고치기를 할 수 없다', async (_, cut) => {
    const { db, service, intro } = await opened();
    await cut(db);
    await expect(service.answer('her-id', intro.id, { answer: 'accept' }, NOW)).rejects.toMatchObject({ response: { code: 'LETTER_CLOSED' } });
    await expect(service.share('her-id', intro.id, NOW)).rejects.toMatchObject({ response: { code: 'LETTER_CLOSED' } });
    await expect(service.changeStory('her-id', intro.id, 's1', { kind: 'omit' }, NOW)).rejects.toMatchObject({ response: { code: 'LETTER_CLOSED' } });
  });

  it('연결된 뒤에 차단해도 상대 프로필·사진이 사라진다', async () => {
    const { db, service, intro, token } = await opened();
    await service.answer('her-id', intro.id, { answer: 'accept' }, NOW);
    await service.answer('him-id', intro.id, { answer: 'accept' }, NOW);
    await db.block.create({ data: { blockerId: 'him-id', blockedId: 'her-id' } });
    expect((await service.list('her-id', NOW)).letters[0]).toMatchObject({ status: 'expired', partner: null });
    await expect(service.photo(token, NOW)).rejects.toMatchObject({ response: { code: 'LETTER_NOT_FOUND' } });
  });

  it('대화가 끝나면 편지도 닫힌다 — 상대 프로필·사진이 사라지고 나간 뒤에도 다시 열리지 않는다 (최종 리뷰 #3)', async () => {
    const { db, service, intro, token } = await opened();
    await service.answer('her-id', intro.id, { answer: 'accept' }, NOW);
    await service.answer('him-id', intro.id, { answer: 'accept' }, NOW);
    db.introductions[0].endedAt = NOW;
    db.introductions[0].endReason = 'polite';
    for (const user of ['her-id', 'him-id']) expect((await service.list(user, NOW)).letters[0]).toMatchObject({ status: 'ended', partner: null });
    await expect(service.photo(token, NOW)).rejects.toMatchObject({ response: { code: 'LETTER_NOT_FOUND' } });
  });
});

describe('공개 허락', () => {
  it('다시 허락해도 한 번만 남는다', async () => {
    const { service, db, intro } = await setup();
    await service.share('her-id', intro.id, NOW);
    await service.share('her-id', intro.id, new Date(NOW.getTime() + HOUR));
    expect(db.introductionSides.find((s) => s.userId === 'her-id')!.sharedAt).toEqual(NOW);
  });
});

describe('답하기', () => {
  it('수락은 양쪽 공개 허락 뒤에만', async () => {
    const { service, intro } = await setup();
    await service.share('her-id', intro.id, NOW);
    await expect(service.answer('her-id', intro.id, { answer: 'accept' }, NOW)).rejects.toMatchObject({ response: { code: 'LETTER_NOT_READY' } });
  });

  it('둘 다 수락하면 연결되고 양쪽에 기쁜 한 줄과 알림', async () => {
    const { service, db, intro, push } = await setup();
    await service.share('her-id', intro.id, NOW);
    await service.share('him-id', intro.id, NOW);
    expect((await service.answer('her-id', intro.id, { answer: 'accept' }, NOW)).status).toBe('open');
    const letter = await service.answer('him-id', intro.id, { answer: 'accept' }, NOW);
    expect(letter.status).toBe('connected');
    expect(db.introductions[0].status).toBe('connected');
    // 첫인사 기한의 시작 (사람과의 대화 설계 5장)
    expect(db.introductions[0].connectedAt).toEqual(NOW);
    for (const id of ['her-id', 'him-id']) expect(linesOf(db, id).some((m) => m.content === GALPI_COPY.letter.connected)).toBe(true);
    expect(push.sent.map((p) => p.to).sort()).toEqual(['tok-her-id', 'tok-him-id']);
    // 연결된 편지는 글이 남는다 — 대화방 첫 장
    expect(letter.why).toBe('그에게 보이는 이유');
  });

  it('같은 편지에 수락이 두 번 와도 한 번만 반영된다', async () => {
    const { service, db, intro } = await setup();
    await service.share('her-id', intro.id, NOW);
    await service.share('him-id', intro.id, NOW);
    const results = await Promise.allSettled([
      service.answer('her-id', intro.id, { answer: 'accept' }, NOW),
      service.answer('her-id', intro.id, { answer: 'accept' }, NOW),
    ]);
    expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1);
    expect(db.introductionSides.filter((s) => s.answer === 'accept')).toHaveLength(1);
  });

  it('만료 시각이 지난 뒤의 수락은 거절된다', async () => {
    const { service, intro } = await setup();
    await service.share('her-id', intro.id, NOW);
    await service.share('him-id', intro.id, NOW);
    await expect(service.answer('her-id', intro.id, { answer: 'accept' }, new Date(EXPIRES.getTime() + 1))).rejects.toMatchObject({ response: { code: 'LETTER_CLOSED' } });
    expect((await service.answer('her-id', intro.id, { answer: 'accept' }, new Date(EXPIRES.getTime() - 1))).myAnswer).toBe('accept');
  });

  it('넘기기는 언제든 — 닫히고 소개 글이 지워진다. 상대에게는 이유 없이 넘김만', async () => {
    const { service, db, intro } = await setup();
    const mine = await service.answer('her-id', intro.id, { answer: 'pass', reason: '대화 결이 다를 것 같아요' }, NOW);
    expect(mine).toMatchObject({ status: 'passed', myAnswer: 'pass', why: null, partner: null, myStories: [] });
    expect(db.introductions[0]).toMatchObject({ status: 'passed', closedReason: 'pass' });
    for (const side of db.introductionSides) expect(side).toMatchObject({ why: null, offPreference: null, stories: [] });
    // 넘긴 이유는 내 갈피 말로 남는다 (서고로 간다)
    const herLines = linesOf(db, 'her-id');
    expect(herLines.some((m) => m.sender === 'user' && m.content === '대화 결이 다를 것 같아요')).toBe(true);
    expect(herLines.some((m) => m.content === GALPI_COPY.letter.passThanks)).toBe(true);
    // 상대: 넘김만, 이유 없음
    const theirs = await service.list('him-id', NOW);
    expect(theirs.letters[0].status).toBe('partnerPassed');
    expect(JSON.stringify(theirs)).not.toContain('대화 결');
    expect(linesOf(db, 'him-id').some((m) => m.content === GALPI_COPY.letter.partnerPassed)).toBe(true);
    expect(linesOf(db, 'him-id').some((m) => m.content.includes('대화 결'))).toBe(false);
  });

  it('이유 없이 넘기면 갈피가 한 번 묻는다', async () => {
    const { service, db, intro } = await setup();
    await service.answer('her-id', intro.id, { answer: 'pass' }, NOW);
    expect(linesOf(db, 'her-id').some((m) => m.content === GALPI_COPY.letter.passAsk)).toBe(true);
  });

  it('넘긴 이유의 연락처·민감정보는 가려서 남긴다', async () => {
    const { service, db, intro } = await setup();
    await service.answer('her-id', intro.id, { answer: 'pass', reason: '교회 다니는 분은 어려워요 010-1234-5678' }, NOW);
    const saved = linesOf(db, 'her-id').find((m) => m.sender === 'user')!;
    expect(saved.content).not.toContain('010-1234-5678');
    expect(saved.content).not.toContain('교회');
  });

  it('닫힌 편지는 하루 동안 닫힘만 보이고 그 뒤에는 목록에서 사라진다', async () => {
    const { service, intro } = await setup();
    await service.answer('her-id', intro.id, { answer: 'pass' }, NOW);
    expect((await service.list('him-id', new Date(NOW.getTime() + 23 * HOUR))).letters).toHaveLength(1);
    expect((await service.list('him-id', new Date(NOW.getTime() + 25 * HOUR))).letters).toHaveLength(0);
  });
});

describe('내 이야기', () => {
  it('제안을 고쳐 담고, 빼고, 되돌린다 — 담은 것만 상대에게 간다', async () => {
    const { service, intro } = await setup();
    let letter = await service.changeStory('her-id', intro.id, 's1', { kind: 'approve', text: '주말마다 빵을 구워요, 단팥빵' }, NOW);
    expect(letter.myStories).toEqual([{ id: 's1', text: '주말마다 빵을 구워요, 단팥빵', state: 'approved', previous: { text: '주말마다 빵을 구워요', state: 'suggested' } }]);
    letter = await service.changeStory('her-id', intro.id, 's1', { kind: 'omit' }, NOW);
    expect(letter.myStories[0].state).toBe('omitted');
    letter = await service.changeStory('her-id', intro.id, 's1', { kind: 'undo' }, NOW);
    expect(letter.myStories[0]).toMatchObject({ state: 'approved', text: '주말마다 빵을 구워요, 단팥빵' });
    letter = await service.changeStory('her-id', intro.id, 'new-1', { kind: 'approve', text: '새로 쓴 이야기' }, NOW);
    expect(letter.myStories.map((s) => s.id)).toEqual(['s1', 'new-1']);
    await service.share('her-id', intro.id, NOW);
    await service.share('him-id', intro.id, NOW);
    expect((await service.list('him-id', NOW)).letters[0].partner?.stories).toEqual(['주말마다 빵을 구워요, 단팥빵', '새로 쓴 이야기']);
  });

  it('내 쪽 기록을 먼저 잠그고 이야기를 읽는다 — 연달아 바꿔도 앞의 변경을 덮지 않게', async () => {
    const { db, service, intro } = await setup();
    const order: string[] = [];
    const sides = db.introductionSide;
    const lock = sides.updateMany.bind(sides);
    const read = sides.findMany.bind(sides);
    vi.spyOn(sides, 'updateMany').mockImplementation(((args: Parameters<typeof lock>[0]) => { order.push('lock'); return lock(args); }) as typeof sides.updateMany);
    vi.spyOn(sides, 'findMany').mockImplementation(((args: Parameters<typeof read>[0]) => { order.push('read'); return read(args); }) as typeof sides.findMany);
    await service.changeStory('her-id', intro.id, 's1', { kind: 'omit' }, NOW);
    expect(order[0]).toBe('lock');
    expect(sides.updateMany).toHaveBeenCalledWith({ where: { introductionId: intro.id, userId: 'her-id' }, data: { userId: 'her-id' } });
  });

  it('너무 긴 글·빈 글은 받지 않고, 닫힌 편지는 고칠 수 없다', async () => {
    const { service, intro } = await setup();
    await expect(service.changeStory('her-id', intro.id, 's1', { kind: 'approve', text: 'ㄱ'.repeat(301) }, NOW)).rejects.toMatchObject({ response: { code: 'VALIDATION_ERROR' } });
    await expect(service.changeStory('her-id', intro.id, 's1', { kind: 'approve', text: '  ' }, NOW)).rejects.toMatchObject({ response: { code: 'VALIDATION_ERROR' } });
    await expect(service.changeStory('her-id', intro.id, 's1', { kind: 'approve', text: '괜찮은 글' }, new Date(EXPIRES.getTime() + 1))).rejects.toMatchObject({ response: { code: 'LETTER_CLOSED' } });
  });
});

describe('편지로 차단하기', () => {
  it('편지 상대를 차단하면 차단이 남고 편지는 양쪽 모두 닫힌다', async () => {
    const { db, service, intro } = await setup();
    await service.share('her-id', intro.id, NOW);
    await service.share('him-id', intro.id, NOW);
    expect(await service.block('her-id', intro.id, NOW)).toMatchObject({ id: intro.id, status: 'expired', partner: null, why: null });
    expect(db.blocks.map((b) => [b.blockerId, b.blockedId])).toEqual([['her-id', 'him-id']]);
    expect((await service.list('him-id', NOW)).letters[0]).toMatchObject({ status: 'expired', partner: null });
  });

  it('다시 차단해도 한 번만 남는다', async () => {
    const { db, service, intro } = await setup();
    await service.block('her-id', intro.id, NOW);
    await service.block('her-id', intro.id, NOW);
    expect(db.blocks).toHaveLength(1);
  });

  it('남의 편지로는 차단할 수 없다', async () => {
    const { db, service, intro } = await setup();
    db.addUser({ id: 'other-id', displayName: '다른', gender: 'female', targetGender: 'male', birthYear: 1996, region1: '서울 종로' });
    await expect(service.block('other-id', intro.id, NOW)).rejects.toMatchObject({ response: { code: 'LETTER_NOT_FOUND' } });
    expect(db.blocks).toHaveLength(0);
  });
});

describe('소개 쉬기', () => {
  it('켜고 끈 값이 목록에 보인다', async () => {
    const { service, db } = await setup();
    expect(await service.setPaused('her-id', true)).toEqual({ paused: true });
    expect(db.users.find((u) => u.id === 'her-id')!.introductionsPaused).toBe(true);
    expect((await service.list('her-id', NOW)).paused).toBe(true);
  });
});

describe('내 소개 상태 (무시·노쇼·기다림 설계 5.1·6.4·9.3)', () => {
  const notice = (db: FakePrisma, over: Record<string, unknown> = {}) =>
    db.noShowCase.create({ data: { userId: 'her-id', appointmentIds: ['appt-secret'], triggeredAt: SENT, noticedAt: SENT, ...over } });

  it('편지 목록에 상태가 함께 온다', async () => {
    const { db, service } = await setup();
    await notice(db);
    const { standing } = await service.list('her-id', NOW);
    expect(standing).toEqual({ slowedUntil: null, noShow: { stage: 'notice', pauseFrom: EXPIRES.toISOString() }, leadWithStory: false });
  });

  it('사정은 가려서 저장하고 읽는 중이 된다 — 두 번 보내면 처음 것이 남는다', async () => {
    const { db, service } = await setup();
    await notice(db);
    const sent = await service.sendNoShowAppeal('her-id', '  우울증 약을 먹는 중이었어요. 010-1234-5678 로 연락 주세요 ', NOW);
    expect(sent.noShow).toEqual({ stage: 'reviewing' });
    expect(JSON.stringify(sent)).not.toMatch(/appt-secret|연락/);
    const saved = db.noShowCases[0].appealText as string;
    expect(saved).not.toMatch(/우울증|1234/);
    expect(saved).toContain('연락 주세요');
    expect((await service.sendNoShowAppeal('her-id', '다른 말', NOW)).noShow).toEqual({ stage: 'reviewing' });
    expect(db.noShowCases[0]).toMatchObject({ appealText: saved, appealAt: NOW });
  });

  it('비었거나 500자를 넘으면 받지 않고, 3일이 지났거나 안내가 없으면 거절한다', async () => {
    const { db, service } = await setup();
    await expect(service.sendNoShowAppeal('her-id', '사정', NOW)).rejects.toMatchObject({ status: 409 });
    await notice(db);
    await expect(service.sendNoShowAppeal('her-id', '   ', NOW)).rejects.toMatchObject({ status: 400 });
    await expect(service.sendNoShowAppeal('her-id', '가'.repeat(501), NOW)).rejects.toMatchObject({ status: 400 });
    await expect(service.sendNoShowAppeal('her-id', '사정', EXPIRES)).rejects.toMatchObject({ status: 409 });
    await expect(service.sendNoShowAppeal('him-id', '남의 안내', NOW)).rejects.toMatchObject({ status: 409 });
    expect(db.noShowCases[0].appealAt).toBeNull();
    await service.sendNoShowAppeal('her-id', '가'.repeat(500), new Date(EXPIRES.getTime() - 1));
    expect(db.noShowCases[0].appealAt).not.toBeNull();
  });

  it('이야기 먼저를 켜면 공개한 뒤 상대 편지에 표시된다', async () => {
    const { service, intro } = await setup();
    expect(await service.setLeadWithStory('him-id', true)).toEqual({ leadWithStory: true });
    expect((await service.list('him-id', NOW)).standing?.leadWithStory).toBe(true);
    await service.share('him-id', intro.id, NOW);
    const opened = await service.share('her-id', intro.id, NOW);
    expect(opened.partner?.leadWithStory).toBe(true);
    expect((await service.list('him-id', NOW)).letters[0].partner?.leadWithStory).toBe(false);
  });
});
