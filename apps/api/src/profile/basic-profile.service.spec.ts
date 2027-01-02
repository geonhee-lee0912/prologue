import { emptyProfile, type SignupProfile } from '@prologue/shared';
import { describe, expect, it } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { BasicProfileService } from './basic-profile.service';

type Row = Record<string, any>;
const match = (row: Row, where: Row = {}) => Object.entries(where).every(([k, v]) => {
  if (v && typeof v === 'object' && 'notIn' in v) return !v.notIn.includes(row[k]);
  if (v && typeof v === 'object' && 'in' in v) return v.in.includes(row[k]);
  return row[k] === v;
});

/** 기본 프로필 저장이 쓰는 표만 흉내 낸다. $transaction 은 실패하면 되돌린다 */
function fakeDb(opts: { failOn?: string } = {}) {
  let db = {
    users: [{ id: 'u1', gender: 'female', birthYear: 1995, status: 'pending', targetGender: 'male', targetAgeMin: null, targetAgeMax: null,
      region1: '미설정', meetingAreas: [] as string[], longDistance: null }] as Row[],
    facts: [] as Row[], consents: [] as Row[], profiles: [] as Row[],
    photos: [
      { id: 'p1', userId: 'u1', isMain: true, sortOrder: 0, deletedAt: null, storageKey: 'k1' },
      { id: 'p2', userId: 'u1', isMain: false, sortOrder: 1, deletedAt: null, storageKey: 'k2' },
      { id: 'p3', userId: 'u1', isMain: false, sortOrder: 2, deletedAt: null, storageKey: 'k3' },
      { id: 'px', userId: 'u2', isMain: true, sortOrder: 0, deletedAt: null, storageKey: 'kx' },
    ] as Row[],
  };
  const fail = (op: string) => { if (opts.failOn === op) throw new Error(`fail ${op}`); };
  const prisma: Row = {
    user: {
      findUnique: async ({ where }: Row) => db.users.find((u) => u.id === where.id) ?? null,
      update: async ({ where, data }: Row) => { fail('user.update'); return Object.assign(db.users.find((u) => u.id === where.id)!, data); },
    },
    profileFact: {
      findMany: async ({ where }: Row) => db.facts.filter((f) => match(f, where)).map((f) => ({ ...f })),
      upsert: async ({ where, create, update }: Row) => {
        const { userId, key } = where.userId_key;
        const row = db.facts.find((f) => f.userId === userId && f.key === key);
        if (row) return Object.assign(row, update);
        const created = { source: 'galpi', letterAllowed: null, verified: false, heardValue: null, heardAt: null, ...create };
        db.facts.push(created);
        return created;
      },
      deleteMany: async ({ where }: Row) => { const before = db.facts.length; db.facts = db.facts.filter((f) => !match(f, where)); return { count: before - db.facts.length }; },
    },
    userConsent: {
      findMany: async ({ where }: Row) => db.consents.filter((c) => match(c, where)),
      createMany: async ({ data }: Row) => { db.consents.push(...data.map((c: Row, i: number) => ({ agreedAt: new Date(Date.now() + i), ...c }))); return { count: data.length }; },
    },
    profile: {
      findUnique: async ({ where }: Row) => db.profiles.find((p) => p.userId === where.userId) ?? null,
      upsert: async ({ where, create, update }: Row) => {
        const row = db.profiles.find((p) => p.userId === where.userId);
        if (row) return Object.assign(row, update);
        db.profiles.push({ ...create });
        return create;
      },
    },
    photo: {
      findMany: async ({ where }: Row) => db.photos.filter((p) => match(p, where)).sort((a, b) => a.sortOrder - b.sortOrder),
      update: async ({ where, data }: Row) => Object.assign(db.photos.find((p) => p.id === where.id)!, data),
      updateMany: async ({ where, data }: Row) => {
        fail('photo.updateMany');
        const rows = db.photos.filter((p) => match(p, where));
        for (const r of rows) Object.assign(r, data);
        return { count: rows.length };
      },
    },
  };
  prisma.$transaction = async (fn: (tx: Row) => Promise<unknown>) => {
    const snapshot = structuredClone(db);
    try { return await fn(prisma); } catch (e) { db = snapshot; throw e; }
  };
  return { get db() { return db; }, prisma: prisma as unknown as PrismaService };
}

const removedKeys: string[][] = [];
const photos = (prisma: PrismaService) => ({
  removeStored: async (keys: string[]) => { removedKeys.push(keys); },
  listMyPhotos: async (userId: string) =>
    (await (prisma as any).photo.findMany({ where: { userId, deletedAt: null } })).map((p: Row) => ({ id: p.id, signedUrl: `https://x/${p.id}` })),
});
const onboarding = { nextStepFor: async () => 'completed' as const };
const service = (prisma: PrismaService) => new BasicProfileService(prisma, photos(prisma) as never, onboarding as never);

const complete: Omit<SignupProfile, 'photos'> = {
  ...emptyProfile, area: '서울 마포구', height: '170', activity: '학생', marriage: '미혼', smoking: '비흡연',
  drinking: '가끔 마시는 편이에요', relationshipPace: '만나는 사람에 따라 달라요', mbti: 'INFP',
  details: { major: { value: '디자인', visible: false } },
};
const save = (prisma: PrismaService, over: Partial<SignupProfile> = {}, rest: Row = {}) =>
  service(prisma).save('u1', { profile: { ...complete, ...over }, photoIds: ['p1'], religionConsent: false, politicalViewConsent: false, ...rest } as never);

describe('기본 프로필 저장', () => {
  it('빈 값은 galpi 칸을 지우지 않는다', async () => {
    const f = fakeDb();
    f.db.facts.push({ userId: 'u1', key: 'company', value: 'A사', source: 'galpi', letterAllowed: true, verified: false });
    await save(f.prisma);
    expect(f.db.facts.find((x) => x.key === 'company')).toMatchObject({ value: 'A사', source: 'galpi', letterAllowed: true });
  });

  it('필수 항목이 다 차면 상태가 active 가 된다', async () => {
    const f = fakeDb();
    const res = await save(f.prisma);
    expect(f.db.users[0]).toMatchObject({ status: 'active', region1: '서울 마포구', targetGender: 'male' });
    expect(res.nextStep).toBe('completed');
    expect(f.db.facts.find((x) => x.key === 'smoking')).toMatchObject({ value: 'no', source: 'self' });
  });

  it('필수 항목이 빠지면 PROFILE_INVALID 와 빠진 항목 이름', async () => {
    const f = fakeDb();
    await expect(save(f.prisma, { height: '' }, { photoIds: [] }))
      .rejects.toMatchObject({ code: 'PROFILE_INVALID', details: { issues: ['대표 사진', '키(cm)'] } });
    expect(f.db.users[0].status).toBe('pending');
  });

  it('민감 칸은 동의가 있을 때만 만들고 동의 행을 남긴다', async () => {
    const f = fakeDb();
    await save(f.prisma, { religion: { value: '불교', visible: false } });
    expect(f.db.facts.find((x) => x.key === 'religion')).toBeUndefined();
    await save(f.prisma, { religion: { value: '불교', visible: false } }, { religionConsent: true });
    expect(f.db.facts.find((x) => x.key === 'religion')).toMatchObject({ value: 'buddhist', source: 'self' });
    expect(f.db.consents).toEqual([expect.objectContaining({ consentType: 'profile_religion', agreed: true, version: '2026-12-draft' })]);
  });

  it('민감 칸은 동의를 거두면 지운다', async () => {
    const f = fakeDb();
    await save(f.prisma, { religion: { value: '불교', visible: false } }, { religionConsent: true });
    await save(f.prisma, { religion: { value: '불교', visible: false } }, { religionConsent: false });
    expect(f.db.facts.find((x) => x.key === 'religion')).toBeUndefined();
    expect(f.db.consents.map((c) => c.agreed)).toEqual([true, false]);
  });

  it('photoIds 순서가 sort_order·대표가 되고 목록에 없는 내 사진은 지운다', async () => {
    const f = fakeDb();
    await save(f.prisma, {}, { photoIds: ['p3', 'p1'] });
    const byId = Object.fromEntries(f.db.photos.map((p) => [p.id, p]));
    expect(byId.p3).toMatchObject({ sortOrder: 0, isMain: true, deletedAt: null });
    expect(byId.p1).toMatchObject({ sortOrder: 1, isMain: false, deletedAt: null });
    expect(byId.p2.deletedAt).toBeInstanceOf(Date);
    expect(byId.px.deletedAt).toBeNull();
  });

  it('저장에서 빠진 사진은 저장소에서도 지운다 — 저장이 실패하면 지우지 않는다', async () => {
    removedKeys.length = 0;
    const f = fakeDb();
    await save(f.prisma, {}, { photoIds: ['p3', 'p1'] });
    expect(removedKeys).toEqual([['k2']]);
    removedKeys.length = 0;
    const g = fakeDb({ failOn: 'photo.updateMany' });
    await expect(save(g.prisma, {}, { photoIds: ['p3', 'p1'] })).rejects.toThrow();
    expect(removedKeys).toEqual([]);
  });

  it('반려된 사진은 대표 사진으로 둘 수 없다', async () => {
    const f = fakeDb();
    f.db.photos.find((p) => p.id === 'p1')!.reviewStatus = 'rejected';
    await expect(save(f.prisma, {}, { photoIds: ['p1', 'p2'] })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    await expect(save(f.prisma, {}, { photoIds: ['p2', 'p1'] })).resolves.toBeTruthy();
  });

  it('모양이 틀리거나 너무 긴 값은 500 이 아니라 VALIDATION_ERROR', async () => {
    for (const over of [{ area: 1 }, { details: { school: 'x' } }, { hobbies: 'x' }, { politicalView: { value: 1, visible: true } },
      { activities: [{ value: 'x' }] }, { area: 'x'.repeat(201) }, { meetingAreas: Array(21).fill('서울') },
      { introductionName: 123 }, { introductionName: 'x'.repeat(201) }]) {
      const f = fakeDb();
      await expect(save(f.prisma, over as never)).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
    }
  });

  it('남의 사진 ID 는 거절한다', async () => {
    const f = fakeDb();
    await expect(save(f.prisma, {}, { photoIds: ['px'] })).rejects.toMatchObject({ code: 'VALIDATION_ERROR' });
  });

  it('중간에 실패하면 아무것도 바뀌지 않는다', async () => {
    const f = fakeDb({ failOn: 'photo.updateMany' });
    await expect(save(f.prisma)).rejects.toThrow('fail photo.updateMany');
    expect(f.db.facts).toEqual([]);
    expect(f.db.users[0]).toMatchObject({ status: 'pending', region1: '미설정' });
  });

  it('GET 은 galpi 칸을 주지 않는다', async () => {
    const f = fakeDb();
    await save(f.prisma, { introductionName: '하루' });
    f.db.facts.push({ userId: 'u1', key: 'company', value: 'B사', source: 'galpi', letterAllowed: true, verified: false });
    const got = await service(f.prisma).get('u1');
    expect(got.details.company).toBeUndefined();
    expect(got).toMatchObject({ smoking: '비흡연', introductionName: '하루', photos: ['https://x/p1'], photoIds: ['p1'] });
  });

  it('GET 은 본인인증의 성별과 만 나이를 함께 준다 — 새 기기에서 나이·성별을 되살린다. 생년월일은 보내지 않는다', async () => {
    const got = await service(fakeDb().prisma).get('u1');
    // 생년월일 칸이 비어 있던 사람은 태어난 해로 센다
    const thisYear = new Date(Date.now() + 9 * 3600_000).getUTCFullYear();
    expect(got.identity).toEqual({ gender: 'female', age: thisYear - 1995 });
  });

  it('소개 기준만 저장 — 사실 칸은 안 건드린다', async () => {
    const f = fakeDb();
    await service(f.prisma).saveCriteria('u1', { targetGender: '', anyAge: false, minAge: '25', maxAge: '33', meetingAreas: ['부산'], longDistance: '' });
    expect(f.db.users[0]).toMatchObject({ targetGender: 'male', targetAgeMin: 25, targetAgeMax: 33, meetingAreas: ['부산'], longDistance: null, region1: '미설정', status: 'pending' });
    expect(f.db.facts).toEqual([]);
  });

  it('소개 기준의 나이 범위가 맞지 않으면 거절한다', async () => {
    const f = fakeDb();
    await expect(service(f.prisma).saveCriteria('u1', { targetGender: '', anyAge: false, minAge: '18', maxAge: '33', meetingAreas: [], longDistance: '' }))
      .rejects.toMatchObject({ code: 'PROFILE_INVALID' });
  });
});
