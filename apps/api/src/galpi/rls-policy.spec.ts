import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// corepack pnpm --filter api test 는 apps/api 에서 돈다
const ROOT = resolve(process.cwd(), '../..');
/** 갈피 엔진 마이그레이션(10-11)이 만든 표 */
const ENGINE_TABLES = [
  'galpi_states',
  'galpi_messages',
  'wiki_claims',
  'wiki_claim_sources',
  'profile_facts',
  'self_reports',
  'llm_usages',
  'push_tokens',
];
/** 대화 에이전트 마이그레이션(12-13)이 만든 표 */
const AGENT_TABLES = ['galpi_schedules'];
const GALPI_TABLES = [...ENGINE_TABLES, ...AGENT_TABLES];

describe('갈피 테이블 RLS (CLAUDE.md 7장)', () => {
  const read = (path: string) => readFileSync(resolve(ROOT, path), 'utf8');

  it('스키마에 갈피 테이블이 모두 있다', () => {
    const schema = read('apps/api/prisma/schema.prisma');
    for (const table of GALPI_TABLES) expect(schema).toContain(`@@map("${table}")`);
  });

  it('갈피 테이블은 전부 RLS 를 켠다', () => {
    const sql = read('supabase/policies/galpi.sql');
    for (const table of GALPI_TABLES) expect(sql).toContain(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;`);
  });

  it('정책을 하나도 만들지 않는다 — 모바일은 직접 읽지도 쓰지도 않는다', () => {
    expect(read('supabase/policies/galpi.sql')).not.toMatch(/CREATE POLICY/i);
  });

  it('마이그레이션 SQL 이 갈피 테이블과 호칭 칸을 만든다', () => {
    const migration = read('apps/api/prisma/migrations/20261011000000_galpi_engine/migration.sql');
    for (const table of ENGINE_TABLES) expect(migration).toContain(`CREATE TABLE "${table}"`);
    expect(migration).toMatch(/ADD COLUMN\s+"display_name" TEXT/);
  });

  it('대화 에이전트 마이그레이션이 일정 표·기다리는 답·말 고유 값을 만든다', () => {
    const migration = read('apps/api/prisma/migrations/20261213000000_galpi_agent/migration.sql');
    for (const table of AGENT_TABLES) expect(migration).toContain(`CREATE TABLE "${table}"`);
    expect(migration).toContain('"reply_due_at"');
    expect(migration).toContain('"client_id"');
  });
});

/** 소개 엔진과 편지 마이그레이션(12-21)이 만든 표 — 넘긴 쪽·근거·짝 판단은 AI 와 서버만 본다 */
const INTRODUCTION_TABLES = ['introductions', 'introduction_sides', 'match_judgements'];

describe('소개 테이블 RLS (CLAUDE.md 7장)', () => {
  const read = (path: string) => readFileSync(resolve(ROOT, path), 'utf8');

  it('소개 테이블은 전부 RLS 를 켜고 정책을 하나도 만들지 않는다', () => {
    const sql = read('supabase/policies/introductions.sql');
    for (const table of INTRODUCTION_TABLES) expect(sql).toContain(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;`);
    expect(sql).not.toMatch(/CREATE POLICY/i);
  });

  it('마이그레이션 SQL 이 소개 표·편지 줄 종류·소개 쉬기 칸을 만든다', () => {
    const migration = read('apps/api/prisma/migrations/20261221000000_introductions/migration.sql');
    for (const table of INTRODUCTION_TABLES) expect(migration).toContain(`CREATE TABLE "${table}"`);
    expect(migration).toContain(`ALTER TYPE "GalpiMessageKind" ADD VALUE 'letter'`);
    expect(migration).toContain('"introductions_paused"');
  });
});

describe('사람 대화 표 RLS (사람과의 대화 설계 8장)', () => {
  const read = (path: string) => readFileSync(resolve(ROOT, path), 'utf8');

  it('사람 메시지 표는 RLS 를 켜고 정책을 하나도 만들지 않는다 — 모바일은 NestJS 를 거친다', () => {
    const sql = read('supabase/policies/person_messages.sql');
    expect(sql).toContain('ALTER TABLE person_messages ENABLE ROW LEVEL SECURITY;');
    expect(sql).not.toMatch(/CREATE POLICY/i);
  });

  it('마이그레이션 SQL 이 메시지 표와 결과·나가기·신고 칸을 만든다', () => {
    const migration = read('apps/api/prisma/migrations/20261222000000_person_chat/migration.sql');
    expect(migration).toContain('CREATE TABLE "person_messages"');
    for (const column of ['connected_at', 'outcome', 'ended_at', 'left_at', 'introduction_id']) expect(migration).toContain(`"${column}"`);
  });
});
