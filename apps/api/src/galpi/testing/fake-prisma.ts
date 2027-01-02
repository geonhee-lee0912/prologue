/**
 * 테스트용 메모리 Prisma — 갈피 서비스가 쓰는 질의 모양만 흉내 낸다.
 * - 흉내 내지 않는 질의 모양은 조용히 넘기지 않고 `FakePrisma: unsupported …` 오류를 던진다:
 *   모르는 연산자·중첩 not·OR/AND/NOT, sources: { none: {} } 밖의 관계 필터, 배열이나 여러 키 orderBy,
 *   skip·cursor·distinct, 0 이하 take, 적용하지 않는 메서드에 넘긴 take·orderBy 같은 인자,
 *   중첩 sources 쓰기 중 create 와 빈 deleteMany 밖의 것.
 *   계획 밖 질의를 쓴 서비스가 거짓으로 통과하지 않게 한다. 그런 질의가 정말 필요하면 여기에 흉내를 더하고 spec 으로 고정한다
 * - select 는 무시하고 행 전체를 돌려준다. 서비스는 select 한 필드만 읽어야 한다(실제 Prisma 타입이 지킨다)
 * - $transaction 은 되돌리기(rollback)도 격리(isolation)도 하지 않는다 — 콜백이 같은 메모리에서 바로 돈다
 * 실제 DB 테스트(RLS pgTAP·통합)는 출시 전 최종 점검에서 한다 (BACKLOG 9절)
 */
import { randomUUID } from 'node:crypto';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Row = Record<string, any>;
type Where = Record<string, any>;

export interface FakeUserInput {
  id: string;
  status?: 'pending' | 'active' | 'suspended' | 'withdrawn';
  identityVerified?: boolean;
  displayName?: string | null;
  /** 소개 기준의 만날 지역 (User.meetingAreas) */
  meetingAreas?: string[];
  consents?: { consentType: string; agreed: boolean; agreedAt?: Date }[];
  /** 소개 기준 칸 (소개 엔진과 편지) */
  gender?: 'male' | 'female';
  targetGender?: 'male' | 'female';
  birthYear?: number;
  /** 생년월일 (User.birthDate). 기본은 비어 있어 태어난 해로 센다 */
  birthDate?: Date | null;
  targetAgeMin?: number | null;
  targetAgeMax?: number | null;
  region1?: string;
  introductionsPaused?: boolean;
  leadWithStory?: boolean;
  withdrawnAt?: Date | null;
  rejoinedFromId?: string | null;
  phoneHash?: string;
  kakaoId?: string | null;
  appleId?: string | null;
  /** 본인인증 해시 — 주면 userAuth 행도 만든다 */
  ciHash?: string;
  membershipType?: 'free' | 'plus' | 'trust_plus';
}

const AI_CONSENTS = ['sensitive_info'];

function clone<T>(value: T): T {
  return structuredClone(value);
}

function time(value: unknown): unknown {
  return value instanceof Date ? value.getTime() : value;
}

function same(a: unknown, b: unknown): boolean {
  return time(a ?? null) === time(b ?? null);
}

/** 흉내 내지 않는 모양은 조용히 넘기지 않고 던진다. 메시지에는 연산자·칸·인자 이름만 쓴다 — 값(본문·이름)은 쓰지 않는다 */
function unsupported(what: string): never {
  throw new Error(`FakePrisma: unsupported ${what}`);
}

function isPlainObject(value: unknown): value is Row {
  return typeof value === 'object' && value !== null && !Array.isArray(value) && !(value instanceof Date);
}

/** 메서드가 읽는 인자만 받는다. select 만 무시한다 — skip·cursor·distinct 나 적용하지 않는 take·orderBy 는 말없이 넘기지 않는다 */
function checkArgs(method: string, args: Row, allowed: readonly string[]): void {
  for (const [key, value] of Object.entries(args)) {
    if (value !== undefined && key !== 'select' && !allowed.includes(key)) unsupported(`argument "${key}" on ${method}`);
  }
}

const COMPARISONS: Record<string, (a: any, b: any) => boolean> = {
  lt: (a, b) => a < b,
  lte: (a, b) => a <= b,
  gt: (a, b) => a > b,
  gte: (a, b) => a >= b,
};

/** 한 칸의 조건이 흉내 낼 수 있는 모양인지 본다 — 등호(null·Date 포함)와 in·not(스칼라·null)·lt·lte·gt·gte */
function checkFilter(field: string, cond: unknown): void {
  if (cond === null || cond instanceof Date || typeof cond !== 'object') return;
  if (Array.isArray(cond)) unsupported(`array filter on "${field}"`);
  for (const [op, operand] of Object.entries(cond as Row)) {
    // Prisma 처럼 undefined 인 연산자는 없는 것으로 본다
    if (operand === undefined) continue;
    if (op === 'path') {
      // Json 칸 — { path: [키…], equals: 값 } 만 흉내 낸다
      if (!Array.isArray(operand) || !operand.every((k) => typeof k === 'string')) unsupported(`"path" operand on "${field}" (an array of keys is required)`);
      if (!Object.hasOwn(cond as Row, 'equals')) unsupported(`"path" without "equals" on "${field}"`);
    } else if (op === 'equals') {
      if (!Object.hasOwn(cond as Row, 'path')) unsupported(`"equals" without "path" on "${field}"`);
    } else if (op === 'in') {
      if (!Array.isArray(operand)) unsupported(`"in" operand on "${field}" (an array is required)`);
    } else if (op === 'not') {
      if (typeof operand === 'object' && operand !== null && !(operand instanceof Date)) unsupported(`nested "not" filter on "${field}"`);
    } else if (Object.hasOwn(COMPARISONS, op)) {
      if (!(operand instanceof Date || typeof operand === 'number' || typeof operand === 'string')) {
        unsupported(`"${op}" operand on "${field}" (a number, string or Date is required)`);
      }
    } else {
      unsupported(`filter operator "${op}" on "${field}"`);
    }
  }
}

/** where 의 모양을 본다. 행이 하나도 없어도 흉내 내지 않는 모양은 드러나도록 질의 앞에서 부른다 */
function checkWhere(where: Where = {}): void {
  for (const [key, cond] of Object.entries(where)) {
    if (cond === undefined) continue;
    if (key === 'OR' || key === 'AND' || key === 'NOT') unsupported(`where key "${key}"`);
    checkFilter(key, cond);
  }
}

function fieldMatches(value: unknown, cond: unknown): boolean {
  if (cond === null || cond instanceof Date || typeof cond !== 'object') return same(value, cond);
  const c = cond as Row;
  if (c.path !== undefined) {
    let at: unknown = value;
    for (const key of c.path as string[]) at = isPlainObject(at) ? at[key] : undefined;
    return at !== undefined && same(at, c.equals);
  }
  if (c.in !== undefined && !(c.in as unknown[]).some((x) => same(value, x))) return false;
  if (c.not !== undefined && same(value, c.not)) return false;
  const v = time(value);
  for (const [op, compare] of Object.entries(COMPARISONS)) {
    if (c[op] === undefined) continue;
    if (v === null || v === undefined || !compare(v, time(c[op]))) return false;
  }
  return true;
}

function evaluate(row: Row, where: Where): boolean {
  return Object.entries(where).every(([key, cond]) => cond === undefined || fieldMatches(row[key], cond));
}

/** 한 칸에 연산자가 여럿이면 모두 맞아야 한다 */
export function matches(row: Row, where: Where = {}): boolean {
  checkWhere(where);
  return evaluate(row, where);
}

function filterRows(rows: Row[], where: Where = {}): Row[] {
  checkWhere(where);
  return rows.filter((row) => evaluate(row, where));
}

/** orderBy 는 키 하나에 asc·desc 만 흉내 낸다 (배열·여러 키·{ sort, nulls } 는 던진다) */
function sortRows(rows: Row[], orderBy?: unknown): Row[] {
  if (orderBy === undefined) return rows;
  const keys = isPlainObject(orderBy) ? Object.entries(orderBy).filter(([, d]) => d !== undefined) : [];
  if (keys.length !== 1) unsupported('orderBy (exactly one key is supported; an array or several keys are not)');
  const [[key, dir]] = keys;
  if (dir !== 'asc' && dir !== 'desc') unsupported(`orderBy direction on "${key}" (only "asc" or "desc")`);
  const sign = dir === 'desc' ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = time(a[key]) as number;
    const y = time(b[key]) as number;
    return x < y ? -sign : x > y ? sign : 0;
  });
}

/** take 는 양수만 흉내 낸다 (Prisma 의 음수 take 는 뒤에서부터 센다) */
function checkTake(method: string, take: unknown): number | undefined {
  if (take === undefined) return undefined;
  if (typeof take !== 'number' || !Number.isInteger(take) || take <= 0) unsupported(`take on ${method} (only a positive integer is supported)`);
  return take;
}

/** include 는 { sources: true } 만 흉내 낸다 */
function includesSources(method: string, include: unknown): boolean {
  if (include === undefined) return false;
  if (!isPlainObject(include)) unsupported(`include on ${method}`);
  for (const [key, value] of Object.entries(include)) {
    if (value !== undefined && (key !== 'sources' || typeof value !== 'boolean')) {
      unsupported(`include "${key}" on ${method} (only { sources: true } is supported)`);
    }
  }
  return include.sources === true;
}

/**
 * 문장을 쓸 때 딸린 sources — create: [{ messageId }] 만 흉내 낸다. update 에서는 빈 deleteMany: {}(그 문장의 출처를 모두 지운다)도 된다.
 * 조건이 있는 deleteMany 나 set·connect·createMany 같은 다른 중첩 연산은 던진다. 아무것도 바꾸기 전에 모양부터 본다
 */
function readSourceWrites(sources: unknown, allowDeleteAll: boolean): { deleteAll: boolean; messageIds: string[] } {
  if (sources === undefined) return { deleteAll: false, messageIds: [] };
  if (!isPlainObject(sources)) unsupported('nested "sources" write (an object is required)');
  let deleteAll = false;
  for (const [op, operand] of Object.entries(sources)) {
    if (operand === undefined || op === 'create') continue;
    if (op !== 'deleteMany' || !allowDeleteAll) unsupported(`nested "sources" operation "${op}"`);
    if (!isPlainObject(operand) || Object.keys(operand).length > 0) unsupported('nested "sources.deleteMany" with a filter (only {} is supported)');
    deleteAll = true;
  }
  const items = sources.create === undefined ? [] : sources.create;
  if (!Array.isArray(items)) unsupported('nested "sources.create" (an array is required)');
  const messageIds = items.map((item: unknown) => {
    if (!isPlainObject(item) || Object.keys(item).length !== 1 || typeof item.messageId !== 'string') {
      unsupported('nested "sources.create" item (only { messageId: string } is supported)');
    }
    return item.messageId as string;
  });
  return { deleteAll, messageIds };
}

function applyData(row: Row, data: Row): void {
  for (const [key, value] of Object.entries(data)) {
    if (value === undefined) continue;
    if (value && typeof value === 'object' && !(value instanceof Date) && !Array.isArray(value)) {
      if ('increment' in value) {
        row[key] = (row[key] ?? 0) + value.increment;
        continue;
      }
      if ('decrement' in value) {
        row[key] = (row[key] ?? 0) - value.decrement;
        continue;
      }
    }
    row[key] = value;
  }
  if ('updatedAt' in row) row.updatedAt = new Date();
}

/**
 * 단순한 표 하나 — 소개 엔진 표·사진·차단. where 는 평평한 칸(filterRows 규칙), findUnique 는 id 또는 묶음 유일 키(a_b: { a, b })
 * uniques: 묶음 유일 키 — 같은 값으로 두 번 만들면 Prisma 처럼 Unique 오류
 */
function simpleTable(name: string, rows: Row[], defaults: () => Row, uniques: string[][]) {
  const byUnique = (where: Row): Row | undefined => {
    const keys = Object.keys(where);
    if (keys.length !== 1) unsupported(`${name}.findUnique where (one key)`);
    const [key] = keys;
    if (key === 'id') return rows.find((r) => r.id === where.id);
    const fields = uniques.find((u) => u.join('_') === key);
    if (!fields) unsupported(`${name}.findUnique key "${key}"`);
    // 한 칸짜리 유일 키는 값을 바로 준다 ({ userId: 'a' })
    return rows.find((r) => fields.every((f) => same(r[f], fields.length === 1 ? where[key] : where[key][f])));
  };
  const find = (method: string, args: { where?: Where; orderBy?: Row; take?: number; skip?: number }) => {
    checkArgs(`${name}.${method}`, args, ['where', 'orderBy', 'take', 'skip']);
    const take = checkTake(`${name}.${method}`, args.take);
    const found = sortRows(filterRows(rows, args.where), args.orderBy).slice(args.skip ?? 0);
    return take === undefined ? found : found.slice(0, take);
  };
  return {
    create: async (args: { data: Row; select?: Row }) => {
      checkArgs(`${name}.create`, args, ['data']);
      const row = { ...defaults(), ...args.data };
      for (const fields of uniques) {
        if (rows.some((r) => fields.every((f) => same(r[f], row[f])))) {
          throw new Error(`Unique constraint failed on the fields: (${fields.join(', ')})`);
        }
      }
      rows.push(row);
      return clone(row);
    },
    findUnique: async (args: { where: Row; select?: Row }) => {
      checkArgs(`${name}.findUnique`, args, ['where']);
      return clone(byUnique(args.where) ?? null);
    },
    findFirst: async (args: { where?: Where; orderBy?: Row; select?: Row } = {}) => clone(find('findFirst', args)[0] ?? null),
    findMany: async (args: { where?: Where; orderBy?: Row; take?: number; skip?: number; select?: Row } = {}) => find('findMany', args).map(clone),
    count: async (args: { where?: Where } = {}) => {
      checkArgs(`${name}.count`, args, ['where']);
      return filterRows(rows, args.where).length;
    },
    update: async (args: { where: Row; data: Row; select?: Row }) => {
      checkArgs(`${name}.update`, args, ['where', 'data']);
      const row = byUnique(args.where);
      if (!row) throw new Error('Record to update not found.');
      applyData(row, args.data);
      return clone(row);
    },
    updateMany: async (args: { where: Where; data: Row }) => {
      checkArgs(`${name}.updateMany`, args, ['where', 'data']);
      const found = filterRows(rows, args.where);
      found.forEach((r) => applyData(r, args.data));
      return { count: found.length };
    },
    deleteMany: async (args: { where: Where }) => {
      checkArgs(`${name}.deleteMany`, args, ['where']);
      const doomed = filterRows(rows, args.where);
      for (const row of doomed) rows.splice(rows.indexOf(row), 1);
      return { count: doomed.length };
    },
  };
}

export class FakePrisma {
  users: Row[] = [];
  galpiStates: Row[] = [];
  galpiMessages: Row[] = [];
  wikiClaims: Row[] = [];
  wikiClaimSources: { claimId: string; messageId: string }[] = [];
  profileFacts: Row[] = [];
  selfReports: Row[] = [];
  llmUsages: Row[] = [];
  pushTokens: Row[] = [];
  galpiSchedules: Row[] = [];
  userAuths: Row[] = [];
  userConsents: Row[] = [];
  refreshTokens: Row[] = [];
  rejoinBlocks: Row[] = [];
  inquiries: Row[] = [];

  /** 기본은 본인인증과 갈피 동의를 마친 활성 사용자 */
  addUser(input: FakeUserInput): void {
    const consents = input.consents ?? AI_CONSENTS.map((consentType) => ({ consentType, agreed: true }));
    this.users.push({
      id: input.id,
      status: input.status ?? 'active',
      identityVerified: input.identityVerified ?? true,
      displayName: input.displayName ?? null,
      meetingAreas: input.meetingAreas ?? [],
      consents: consents.map((c, i) => ({ agreedAt: new Date(Date.UTC(2026, 9, 1, 0, 0, i)), ...c })),
      gender: input.gender ?? 'female',
      targetGender: input.targetGender ?? 'male',
      birthYear: input.birthYear ?? 1995,
      birthDate: input.birthDate ?? null,
      targetAgeMin: input.targetAgeMin ?? null,
      targetAgeMax: input.targetAgeMax ?? null,
      region1: input.region1 ?? '서울',
      introductionsPaused: input.introductionsPaused ?? false,
      leadWithStory: input.leadWithStory ?? false,
      withdrawnAt: input.withdrawnAt ?? null,
      rejoinedFromId: input.rejoinedFromId ?? null,
      suspensionReason: null,
      phoneHash: input.phoneHash ?? `phone-${input.id}`,
      kakaoId: input.kakaoId ?? null,
      appleId: input.appleId ?? null,
      membershipType: input.membershipType ?? 'free',
    });
    if (input.ciHash) this.userAuths.push({ userId: input.id, identityCiHash: input.ciHash });
  }

  /** 사용자 행 → Prisma 가 돌려주는 모양 (관계는 auth·profile·consents 만) */
  private userView(u: Row): Row {
    const { identityVerified, displayName, consents, ...rest } = u;
    return clone({
      ...rest,
      auth: { identityVerified },
      profile: { displayName },
      consents: sortRows(consents, { agreedAt: 'desc' }),
    });
  }

  user = {
    /** where 는 유일 키 하나 (id·phoneHash·kakaoId·appleId·rejoinedFromId) */
    findUnique: async (args: { where: Row; select?: Row }) => {
      checkArgs('user.findUnique', args, ['where']);
      const keys = Object.keys(args.where);
      if (keys.length !== 1 || !['id', 'phoneHash', 'kakaoId', 'appleId', 'rejoinedFromId'].includes(keys[0])) unsupported('user.findUnique where');
      const u = this.users.find((x) => x[keys[0]] === args.where[keys[0]]);
      return u ? this.userView(u) : null;
    },
    create: async (args: { data: Row }) => {
      checkArgs('user.create', args, ['data']);
      for (const key of ['id', 'phoneHash', 'kakaoId', 'appleId', 'rejoinedFromId']) {
        if (args.data[key] != null && this.users.some((u) => u[key] === args.data[key])) throw new Error(`Unique constraint failed on the fields: (${key})`);
      }
      this.addUser(args.data as FakeUserInput);
      return this.userView(this.users[this.users.length - 1]);
    },
    updateMany: async (args: { where: Where; data: Row }) => {
      checkArgs('user.updateMany', args, ['where', 'data']);
      const rows = filterRows(this.users, args.where);
      rows.forEach((r) => applyData(r, args.data));
      return { count: rows.length };
    },
    /** where 는 사용자 행의 평평한 칸만 (identityVerified·displayName 포함) */
    findMany: async (args: { where?: Where; select?: Row } = {}) => {
      checkArgs('user.findMany', args, ['where']);
      return filterRows(this.users, args.where).map((u) => this.userView(u));
    },
    update: async (args: { where: { id: string }; data: Row; select?: Row }) => {
      checkArgs('user.update', args, ['where', 'data']);
      const u = this.users.find((x) => x.id === args.where.id);
      if (!u) throw new Error('Record to update not found.');
      applyData(u, args.data);
      return this.userView(u);
    },
  };

  userAuth = {
    /** include 는 { user: true } 만 */
    findUnique: async (args: { where: Row; include?: { user: true } }) => {
      checkArgs('userAuth.findUnique', args, ['where', 'include']);
      const [[key, value]] = Object.entries(args.where);
      if (key !== 'userId' && key !== 'identityCiHash') unsupported(`userAuth.findUnique key "${key}"`);
      const row = this.userAuths.find((a) => a[key] === value);
      if (!row) return null;
      return clone({ ...row, ...(args.include ? { user: this.users.find((u) => u.id === row.userId) } : {}) }) as Row;
    },
    create: async (args: { data: Row }) => {
      checkArgs('userAuth.create', args, ['data']);
      if (this.userAuths.some((a) => a.userId === args.data.userId || a.identityCiHash === args.data.identityCiHash)) {
        throw new Error('Unique constraint failed on the fields: (identity_ci_hash)');
      }
      this.userAuths.push({ ...args.data });
      return clone(args.data);
    },
    update: async (args: { where: { userId: string }; data: Row }) => {
      checkArgs('userAuth.update', args, ['where', 'data']);
      const row = this.userAuths.find((a) => a.userId === args.where.userId);
      if (!row) throw new Error('Record to update not found: user_auths');
      applyData(row, args.data);
      return clone(row);
    },
  };

  userConsent = {
    createMany: async (args: { data: Row[] }) => {
      checkArgs('userConsent.createMany', args, ['data']);
      this.userConsents.push(...args.data);
      return { count: args.data.length };
    },
  };

  refreshToken = simpleTable('refreshToken', this.refreshTokens, () => ({ id: randomUUID(), revokedAt: null }), []);

  inquiry = simpleTable('inquiry', this.inquiries, () => ({ id: randomUUID(), createdAt: new Date(), answeredAt: null, answeredBy: null, memo: null }), []);

  rejoinBlock = simpleTable('rejoinBlock', this.rejoinBlocks, () => ({}), [['ciHash']]);

  galpiState = {
    findUnique: async (args: { where: { userId: string } }) => {
      checkArgs('galpiState.findUnique', args, ['where']);
      return clone(this.galpiStates.find((s) => s.userId === args.where.userId) ?? null) as Row | null;
    },
    findMany: async (args: { where?: Where; orderBy?: Row; take?: number } = {}) => {
      checkArgs('galpiState.findMany', args, ['where', 'orderBy', 'take']);
      const take = checkTake('galpiState.findMany', args.take);
      const rows = sortRows(filterRows(this.galpiStates, args.where), args.orderBy);
      return (take === undefined ? rows : rows.slice(0, take)).map(clone);
    },
    create: async (args: { data: Row }) => {
      checkArgs('galpiState.create', args, ['data']);
      const { data } = args;
      if (this.galpiStates.some((s) => s.userId === data.userId)) {
        throw new Error('Unique constraint failed on the fields: (`user_id`)');
      }
      const now = new Date();
      const row = {
        firstMeetingAt: now,
        userTurns: 0,
        turnsSinceIngest: 0,
        knownAt: null,
        speechLevel: 'mixed',
        casualOfferedAt: null,
        lastUserMessageAt: null,
        lastProactiveAt: null,
        unansweredProactive: 0,
        lastIngestAt: null,
        shortAnswerStreak: 0,
        followUpCount: 0,
        galpiQuestionStreak: 0,
        turnsSinceChoice: 99,
        lastSignals: null,
        firstDayClosedAt: null,
        threadOpener: null,
        threadAt: null,
        dayKey: null,
        dayBatches: 0,
        dayFreeUsed: 0,
        limitAnnouncedAt: null,
        pitchLastAt: null,
        pitchRestUntil: null,
        replyDueAt: null,
        replyTier: null,
        replyChoiceAnswer: false,
        answeredThrough: null,
        createdAt: now,
        updatedAt: now,
        ...data,
      };
      this.galpiStates.push(row);
      return clone(row);
    },
    update: async (args: { where: { userId: string }; data: Row }) => {
      checkArgs('galpiState.update', args, ['where', 'data']);
      const row = this.galpiStates.find((s) => s.userId === args.where.userId);
      if (!row) throw new Error('Record to update not found: galpi_states');
      applyData(row, args.data);
      return clone(row);
    },
    updateMany: async (args: { where: Where; data: Row }) => {
      checkArgs('galpiState.updateMany', args, ['where', 'data']);
      const rows = filterRows(this.galpiStates, args.where);
      rows.forEach((r) => applyData(r, args.data));
      return { count: rows.length };
    },
  };

  galpiMessage = {
    create: async (args: { data: Row }) => {
      checkArgs('galpiMessage.create', args, ['data']);
      // (userId, clientId) 는 겹칠 수 없다 — null 은 겹침으로 보지 않는다 (실제 DB 의 유일 색인과 같다)
      const { userId, clientId } = args.data;
      if (clientId != null && this.galpiMessages.some((m) => m.userId === userId && m.clientId === clientId)) {
        throw Object.assign(new Error('Unique constraint failed on the fields: (`user_id`,`client_id`)'), { code: 'P2002' });
      }
      const row = {
        clientId: null,
        id: randomUUID(),
        kind: 'text',
        expression: null,
        quickReply: null,
        answeredKey: null,
        skipped: false,
        proactive: false,
        safety: false,
        sensitiveCategories: [],
        createdAt: new Date(),
        ...args.data,
      };
      this.galpiMessages.push(row);
      return clone(row);
    },
    findMany: async (args: { where?: Where; orderBy?: Row; take?: number; select?: Row } = {}) => {
      checkArgs('galpiMessage.findMany', args, ['where', 'orderBy', 'take']);
      const take = checkTake('galpiMessage.findMany', args.take);
      const rows = sortRows(filterRows(this.galpiMessages, args.where), args.orderBy);
      return (take === undefined ? rows : rows.slice(0, take)).map(clone);
    },
    findFirst: async (args: { where?: Where; orderBy?: Row; select?: Row } = {}) => {
      checkArgs('galpiMessage.findFirst', args, ['where', 'orderBy']);
      const rows = sortRows(filterRows(this.galpiMessages, args.where), args.orderBy);
      return rows[0] ? clone(rows[0]) : null;
    },
    updateMany: async (args: { where: Where; data: Row }) => {
      checkArgs('galpiMessage.updateMany', args, ['where', 'data']);
      const rows = filterRows(this.galpiMessages, args.where);
      rows.forEach((r) => applyData(r, args.data));
      return { count: rows.length };
    },
    deleteMany: async (args: { where: Where }) => {
      checkArgs('galpiMessage.deleteMany', args, ['where']);
      const ids = new Set(filterRows(this.galpiMessages, args.where).map((m) => m.id));
      this.galpiMessages = this.galpiMessages.filter((m) => !ids.has(m.id));
      this.wikiClaimSources = this.wikiClaimSources.filter((s) => !ids.has(s.messageId));
      // 출처 말이 지워지면 일정도 지워진다 (onDelete: Cascade)
      this.galpiSchedules = this.galpiSchedules.filter((s) => !s.sourceMessageId || !ids.has(s.sourceMessageId));
      return { count: ids.size };
    },
  };

  wikiClaim = {
    findMany: async (args: { where?: Where; orderBy?: Row; include?: { sources?: boolean }; select?: Row } = {}) => {
      checkArgs('wikiClaim.findMany', args, ['where', 'orderBy', 'include']);
      const include = includesSources('wikiClaim.findMany', args.include);
      return sortRows(this.claimRows(args.where), args.orderBy).map((c) => this.withSources(c, include));
    },
    findFirst: async (args: { where?: Where; include?: { sources?: boolean } } = {}) => {
      checkArgs('wikiClaim.findFirst', args, ['where', 'include']);
      const include = includesSources('wikiClaim.findFirst', args.include);
      const claim = this.claimRows(args.where)[0];
      return claim ? this.withSources(claim, include) : null;
    },
    create: async (args: { data: Row }) => {
      checkArgs('wikiClaim.create', args, ['data']);
      const { sources, ...rest } = args.data;
      const { messageIds } = readSourceWrites(sources, false);
      const now = new Date();
      const row = { id: randomUUID(), createdAt: now, updatedAt: now, ...rest };
      this.wikiClaims.push(row);
      for (const messageId of messageIds) this.wikiClaimSources.push({ claimId: row.id, messageId });
      return clone(row);
    },
    update: async (args: { where: { id: string }; data: Row }) => {
      checkArgs('wikiClaim.update', args, ['where', 'data']);
      const { sources, ...rest } = args.data;
      const { deleteAll, messageIds } = readSourceWrites(sources, true);
      const row = this.wikiClaims.find((c) => c.id === args.where.id);
      if (!row) throw new Error('Record to update not found: wiki_claims');
      applyData(row, rest);
      if (deleteAll) this.wikiClaimSources = this.wikiClaimSources.filter((s) => s.claimId !== row.id);
      for (const messageId of messageIds) {
        if (this.wikiClaimSources.some((x) => x.claimId === row.id && x.messageId === messageId)) {
          throw new Error('Unique constraint failed on the fields: (`claim_id`,`message_id`)');
        }
        this.wikiClaimSources.push({ claimId: row.id, messageId });
      }
      return clone(row);
    },
    deleteMany: async (args: { where: Where }) => {
      checkArgs('wikiClaim.deleteMany', args, ['where']);
      const ids = new Set(this.claimRows(args.where).map((c) => c.id));
      this.wikiClaims = this.wikiClaims.filter((c) => !ids.has(c.id));
      this.wikiClaimSources = this.wikiClaimSources.filter((s) => !ids.has(s.claimId));
      return { count: ids.size };
    },
  };

  profileFact = {
    findMany: async (args: { where?: Where; select?: Row } = {}) => {
      checkArgs('profileFact.findMany', args, ['where']);
      return filterRows(this.profileFacts, args.where).map(clone);
    },
    upsert: async (args: { where: { userId_key: { userId: string; key: string } }; create: Row; update: Row }) => {
      checkArgs('profileFact.upsert', args, ['where', 'create', 'update']);
      const { userId, key } = args.where.userId_key;
      const row = this.profileFacts.find((f) => f.userId === userId && f.key === key);
      if (row) {
        applyData(row, args.update);
        return clone(row);
      }
      const now = new Date();
      const created = { id: randomUUID(), value: null, source: 'galpi', letterAllowed: null, verified: false, verifiedAt: null, verifiedLevel: null, heardValue: null, heardAt: null, createdAt: now, updatedAt: now, ...args.create };
      this.profileFacts.push(created);
      return clone(created);
    },
  };

  selfReport = {
    count: async (args: { where?: Where } = {}) => {
      checkArgs('selfReport.count', args, ['where']);
      return filterRows(this.selfReports, args.where).length;
    },
    create: async (args: { data: Row }) => {
      checkArgs('selfReport.create', args, ['data']);
      const row = { id: randomUUID(), paid: false, createdAt: new Date(), ...args.data };
      this.selfReports.push(row);
      return clone(row);
    },
    findFirst: async (args: { where?: Where; orderBy?: Row } = {}) => {
      checkArgs('selfReport.findFirst', args, ['where', 'orderBy']);
      const rows = sortRows(filterRows(this.selfReports, args.where), args.orderBy);
      return rows[0] ? clone(rows[0]) : null;
    },
  };

  llmUsage = {
    create: async (args: { data: Row }) => {
      checkArgs('llmUsage.create', args, ['data']);
      const row = { id: randomUUID(), cachedInputTokens: 0, createdAt: new Date(), ...args.data };
      this.llmUsages.push(row);
      return clone(row);
    },
  };

  pushToken = {
    findUnique: async (args: { where: { userId: string } }) => {
      checkArgs('pushToken.findUnique', args, ['where']);
      return clone(this.pushTokens.find((t) => t.userId === args.where.userId) ?? null) as Row | null;
    },
    upsert: async (args: { where: { userId: string }; create: Row; update: Row }) => {
      checkArgs('pushToken.upsert', args, ['where', 'create', 'update']);
      const row = this.pushTokens.find((t) => t.userId === args.where.userId);
      if (row) {
        applyData(row, args.update);
        return clone(row);
      }
      const created = { updatedAt: new Date(), ...args.create };
      this.pushTokens.push(created);
      return clone(created);
    },
    deleteMany: async (args: { where: Where }) => {
      checkArgs('pushToken.deleteMany', args, ['where']);
      const doomed = filterRows(this.pushTokens, args.where);
      this.pushTokens = this.pushTokens.filter((t) => !doomed.includes(t));
      return { count: doomed.length };
    },
  };

  galpiSchedule = {
    create: async (args: { data: Row }) => {
      checkArgs('galpiSchedule.create', args, ['data']);
      const row = { id: randomUUID(), askedAt: null, sourceMessageId: null, createdAt: new Date(), ...args.data };
      this.galpiSchedules.push(row);
      return clone(row);
    },
    findMany: async (args: { where?: Where; orderBy?: Row; take?: number; select?: Row } = {}) => {
      checkArgs('galpiSchedule.findMany', args, ['where', 'orderBy', 'take']);
      const take = checkTake('galpiSchedule.findMany', args.take);
      const rows = sortRows(filterRows(this.galpiSchedules, args.where), args.orderBy);
      return (take === undefined ? rows : rows.slice(0, take)).map(clone);
    },
    count: async (args: { where?: Where } = {}) => {
      checkArgs('galpiSchedule.count', args, ['where']);
      return filterRows(this.galpiSchedules, args.where).length;
    },
    updateMany: async (args: { where: Where; data: Row }) => {
      checkArgs('galpiSchedule.updateMany', args, ['where', 'data']);
      const rows = filterRows(this.galpiSchedules, args.where);
      rows.forEach((r) => applyData(r, args.data));
      return { count: rows.length };
    },
  };

  // ── 소개 엔진과 편지 ──
  introductions: Row[] = [];
  introductionSides: Row[] = [];
  matchJudgements: Row[] = [];
  photos: Row[] = [];
  blocks: Row[] = [];

  introduction = simpleTable('introduction', this.introductions, () => ({
    id: randomUUID(),
    status: 'open',
    closedAt: null,
    closedReason: null,
    connectedAt: null,
    firstMessageAt: null,
    firstMessageBy: null,
    outcome: null,
    outcomeAt: null,
    endedAt: null,
    endReason: null,
    endedBy: null,
    createdAt: new Date(),
  }), [['userAId', 'userBId']]);

  introductionSide = simpleTable('introductionSide', this.introductionSides, () => ({
    id: randomUUID(),
    why: null,
    offPreference: null,
    groundClaimIds: [],
    stories: [],
    sharedAt: null,
    answer: null,
    answeredAt: null,
    reminded: [],
    leftAt: null,
    createdAt: new Date(),
  }), [['introductionId', 'userId']]);

  matchJudgement = simpleTable('matchJudgement', this.matchJudgements, () => ({ id: randomUUID(), introductionId: null }), []);

  photo = simpleTable('photo', this.photos, () => ({
    id: randomUUID(),
    isMain: false,
    sortOrder: 0,
    reviewStatus: 'pending',
    deletedAt: null,
    createdAt: new Date(),
  }), []);

  block = simpleTable('block', this.blocks, () => ({ id: randomUUID(), createdAt: new Date() }), [['blockerId', 'blockedId']]);

  // ── 사람과의 대화 ──
  personMessages: Row[] = [];
  reports: Row[] = [];

  personMessage = simpleTable('personMessage', this.personMessages, () => ({ id: randomUUID(), kind: 'text', appointmentId: null }), [['senderId', 'clientId']]);

  // ── 약속과 만남 ──
  appointments: Row[] = [];
  appointmentSides: Row[] = [];
  verifiedVenueVisits: Row[] = [];

  appointment = simpleTable('appointment', this.appointments, () => ({
    id: randomUUID(),
    address: null,
    venueId: null,
    status: 'pending',
    replyToId: null,
    revisionOfId: null,
    createdAt: new Date(),
    decidedAt: null,
  }), [['proposerId', 'clientId']]);

  appointmentSide = simpleTable('appointmentSide', this.appointmentSides, () => ({ askedAt: null, attendance: null, answeredAt: null }), [['appointmentId', 'userId']]);

  verifiedVenueVisit = simpleTable('verifiedVenueVisit', this.verifiedVenueVisits, () => ({
    tags: [],
    useForRecommendations: false,
    note: null,
  }), [['reviewerId', 'appointmentId']]);

  report = simpleTable('report', this.reports, () => ({
    id: randomUUID(),
    conversationId: null,
    messageId: null,
    introductionId: null,
    description: null,
    status: 'pending',
    resolutionNote: null,
    resolvedAt: null,
    createdAt: new Date(),
    updatedAt: new Date(),
  }), []);

  // ── 무시·노쇼·기다림 ──
  noShowCases: Row[] = [];
  introductionWaits: Row[] = [];
  adminAuditLogs: Row[] = [];

  noShowCase = simpleTable('noShowCase', this.noShowCases, () => ({
    id: randomUUID(),
    appointmentIds: [],
    appealText: null,
    appealAt: null,
    decision: null,
    decidedAt: null,
    decidedBy: null,
    memo: null,
    resultNotedAt: null,
  }), [['userId', 'triggeredAt']]);

  introductionWait = simpleTable('introductionWait', this.introductionWaits, () => ({
    days: 0,
    sinceAt: null,
    countedOn: null,
    longSince: null,
    noteDays: 0,
    notedAt: null,
    passHelpAt: null,
    slowNotedFrom: null,
    lastNoticeOn: null,
  }), [['userId']]);

  adminAuditLog = simpleTable('adminAuditLog', this.adminAuditLogs, () => ({ id: randomUUID(), createdAt: new Date() }), []);

  async $transaction<T>(fn: (tx: this) => Promise<T>): Promise<T> {
    return fn(this);
  }

  /** 조건에 맞는 문장. 관계 필터는 sources: { none: {} } 하나만 흉내 낸다 */
  private claimRows(where: Where = {}): Row[] {
    const { sources, ...rest } = where;
    if (sources !== undefined) {
      const keys = isPlainObject(sources) ? Object.keys(sources) : [];
      if (keys.length !== 1 || keys[0] !== 'none' || !isPlainObject(sources.none) || Object.keys(sources.none).length > 0) {
        unsupported('relation filter on "sources" (only { none: {} } is supported)');
      }
    }
    return filterRows(this.wikiClaims, rest).filter((claim) => sources === undefined || !this.wikiClaimSources.some((s) => s.claimId === claim.id));
  }

  private withSources(claim: Row, include: boolean): Row {
    const row = clone(claim);
    if (include) row.sources = this.wikiClaimSources.filter((s) => s.claimId === claim.id).map(clone);
    return row;
  }
}
