import { Logger } from '@nestjs/common';
import { GALPI_COPY } from '@prologue/shared';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { KnownService } from './known.service';
import { FakePrisma } from './testing/fake-prisma';
import { WikiService } from './wiki/wiki.service';

const NOW = new Date('2026-10-11T03:00:00Z');

async function setup(opts: { turns?: number } = {}) {
  const db = new FakePrisma();
  db.addUser({ id: 'u1', displayName: '지은' });
  await db.galpiState.create({ data: { userId: 'u1', userTurns: opts.turns ?? 12 } });
  for (const page of ['now', 'now', 'people', 'people', 'relationship', 'relationship']) {
    await db.wikiClaim.create({ data: { userId: 'u1', page, text: `${page} 문장` } });
  }
  for (const [key, value] of [['smoking', 'no'], ['marriage_intent', 'yes']]) {
    await db.profileFact.upsert({ where: { userId_key: { userId: 'u1', key } }, create: { userId: 'u1', key, value }, update: {} });
  }
  const prisma = db as unknown as PrismaService;
  const known = new KnownService(prisma, new WikiService(prisma));
  return { db, known };
}

/**
 * FakePrisma 의 $transaction 은 되돌리지 않는다. 진짜 DB 처럼 — 안에서는 복사본에 쓰고, 끝까지 가면 반영하고, 던지면 버린다.
 * 콜백에 넘긴 tx 가 아닌 바깥 클라이언트로 쓴 것은 트랜잭션에 묶이지 않는다. 호출이 하나일 때만 쓴다(행 잠금은 흉내 내지 않는다)
 */
function realTransactions(db: FakePrisma, patch: (tx: FakePrisma) => void): void {
  db.$transaction = async (fn) => {
    const tx = new FakePrisma();
    const copy = tx as unknown as Record<string, unknown>;
    for (const [key, rows] of Object.entries(db)) if (Array.isArray(rows)) copy[key] = structuredClone(rows);
    patch(tx);
    const result = await fn(tx);
    for (const [key, rows] of Object.entries(copy)) if (Array.isArray(rows)) (db as unknown as Record<string, unknown>)[key] = rows;
    return result;
  };
}

describe('알게 된 순간 (스펙 5.4) — 첫 리포트 대신 만날 지역을 묻는다 (소개 준비 연결 설계)', () => {
  // 로그가 테스트 출력에 섞이지 않게 막고, 무엇을 남겼는지 확인한다
  let log: MockInstance<Logger['log']>;
  let warn: MockInstance<Logger['warn']>;

  beforeEach(() => {
    log = vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
    warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
  });

  afterEach(() => {
    log.mockRestore();
    warn.mockRestore();
  });

  it('아직 모자라면 false 이고 아무것도 넣지 않는다', async () => {
    const { db, known } = await setup({ turns: 5 });
    expect(await known.checkAndMarkKnown('u1', NOW)).toBe(false);
    expect(db.galpiStates[0].knownAt).toBeNull();
    expect(db.galpiMessages).toHaveLength(0);
  });

  it('처음 알게 된 순간 표시하고 지역 확인 카드를 넣는다 — 리포트는 쓰지 않는다', async () => {
    const { db, known } = await setup();
    expect(await known.checkAndMarkKnown('u1', NOW)).toBe(true);
    expect(db.galpiStates[0].knownAt).toEqual(NOW);
    expect(db.selfReports).toHaveLength(0);
    expect(db.galpiMessages).toHaveLength(2);
    const [face, ask] = db.galpiMessages;
    expect(face).toMatchObject({ sender: 'galpi', kind: 'emoticon', expression: 'proud' });
    expect(ask).toMatchObject({ sender: 'galpi', kind: 'text', content: GALPI_COPY.meetingAreaAsk, quickReply: { type: 'meeting_area' }, answeredKey: null });
    expect(ask.createdAt.getTime()).toBeGreaterThan(face.createdAt.getTime());
  });

  it('이미 알게 됐으면 false 이고 카드를 다시 넣지 않는다', async () => {
    const { db, known } = await setup();
    await known.checkAndMarkKnown('u1', NOW);
    expect(await known.checkAndMarkKnown('u1', NOW)).toBe(false);
    expect(db.galpiMessages).toHaveLength(2);
  });

  it('두 곳에서 동시에 불러도 카드는 한 번', async () => {
    const { db, known } = await setup();
    const results = await Promise.all([known.checkAndMarkKnown('u1', NOW), known.checkAndMarkKnown('u1', NOW)]);
    expect(results.filter(Boolean)).toHaveLength(1);
    expect(db.galpiMessages).toHaveLength(2);
    expect(log).toHaveBeenCalledTimes(1);
  });

  it('알게 됨 표시와 카드는 한 트랜잭션이다 — 저장하다 실패하면 표시도 카드도 남지 않고, 다음에 다시 보면 한 번 생긴다', async () => {
    const { db, known } = await setup();
    let failures = 1;
    realTransactions(db, (tx) => {
      const create = tx.galpiMessage.create;
      tx.galpiMessage.create = async (args) => {
        if (failures-- > 0) throw new Error('db down');
        return create(args);
      };
    });

    await expect(known.checkAndMarkKnown('u1', NOW)).rejects.toThrow('db down');
    expect(db.galpiStates[0].knownAt).toBeNull();
    expect(db.galpiMessages).toHaveLength(0);

    expect(await known.checkAndMarkKnown('u1', NOW)).toBe(true);
    expect(db.galpiStates[0].knownAt).toEqual(NOW);
    expect(db.galpiMessages).toHaveLength(2);
  });

  it('카드는 이미 저장된 말 뒤에 놓인다', async () => {
    const { db, known } = await setup();
    const later = new Date(NOW.getTime() + 60_000);
    await db.galpiMessage.create({ data: { userId: 'u1', sender: 'user', kind: 'text', content: '늦게 온 말', createdAt: later } });
    await known.checkAndMarkKnown('u1', NOW);
    const ask = db.galpiMessages.find((m) => m.content === GALPI_COPY.meetingAreaAsk);
    expect(ask?.createdAt.getTime()).toBeGreaterThan(later.getTime());
  });

  it('로그에는 사용자 ID 만 남긴다 (CLAUDE.md 10.3)', async () => {
    const { known } = await setup();
    await known.checkAndMarkKnown('u1', NOW);
    expect(log).toHaveBeenCalledWith('known user=u1');
    const logged = JSON.stringify([...log.mock.calls, ...warn.mock.calls]);
    expect(logged).not.toContain('지은');
  });

  it('저장을 못 해도 경고에는 사용자 ID 만 남기고 오류 내용은 쓰지 않는다 (CLAUDE.md 10.3)', async () => {
    const { db, known } = await setup();
    realTransactions(db, (tx) => {
      tx.galpiMessage.create = async () => {
        throw new Error('db down');
      };
    });
    await expect(known.checkAndMarkKnown('u1', NOW)).rejects.toThrow('db down');
    expect(warn).toHaveBeenCalledWith('known failed user=u1 error=Error');
    expect(JSON.stringify(warn.mock.calls)).not.toContain('db down');
  });
});
