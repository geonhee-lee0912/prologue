import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

// corepack pnpm --filter api test 는 apps/api 에서 돈다
const ROOT = resolve(process.cwd(), '../..');
const POLICIES = resolve(ROOT, 'supabase/policies');
// 모바일·관리자 앱이 직접 읽지 않는 테이블 — 정책 없이 RLS 만 켠다 (BACKLOG 2)
const SERVICE_ONLY = ['users', 'user_auths', 'user_consents', 'refresh_tokens', 'admin_users', 'admin_reviews', 'admin_audit_logs', 'verified_venue_visits'];
// 정책 SQL 에 나오지만 테이블이 아닌 이름 (역할, 시스템 카탈로그)
const NOT_TABLES = new Set(['anon', 'authenticated', 'service_role', 'public', 'pg_publication_tables']);

const read = (path: string) => readFileSync(path, 'utf8');
const schemaTables = () =>
  [...read(resolve(ROOT, 'apps/api/prisma/schema.prisma')).matchAll(/@@map\("([a-z_]+)"\)/g)].map((m) => m[1]);
const policyFiles = () => readdirSync(POLICIES).filter((f) => f.endsWith('.sql'));

describe('RLS 적용 범위 (CLAUDE.md 7장·14장)', () => {
  it('스키마의 모든 테이블이 어느 정책 파일에서든 RLS 를 켠다', () => {
    const sql = policyFiles()
      .map((f) => read(resolve(POLICIES, f)))
      .join('\n');
    const missing = schemaTables().filter((t) => !sql.includes(`ALTER TABLE ${t} ENABLE ROW LEVEL SECURITY;`));
    expect(missing).toEqual([]);
  });

  it('정책 파일이 가리키는 테이블은 모두 스키마에 있다 — 없는 테이블이면 pnpm db:rls 가 그 파일에서 멈춘다', () => {
    const tables = new Set(schemaTables());
    const unknown = policyFiles().flatMap((f) => {
      const sql = read(resolve(POLICIES, f)).replace(/--.*$/gm, '');
      return [...sql.matchAll(/\b(?:ALTER TABLE|FROM|JOIN|ON)\s+([a-z_]+)/g)]
        .map((m) => m[1])
        .filter((name) => !tables.has(name) && !NOT_TABLES.has(name))
        .map((name) => `${f}: ${name}`);
    });
    expect(unknown).toEqual([]);
  });

  it('서비스 전용 테이블은 정책을 만들지 않는다 — anon·authenticated 는 전부 거부', () => {
    for (const table of SERVICE_ONLY) {
      const sql = read(resolve(POLICIES, `${table}.sql`));
      expect(sql).toContain(`ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;`);
      expect(sql).not.toMatch(/CREATE POLICY/i);
    }
  });

  it('노쇼 사안과 기다림 표는 만들 때부터 RLS 를 켜고 앱 역할의 권한을 거둔다', () => {
    const migration = read(resolve(ROOT, 'apps/api/prisma/migrations/20261224000000_conduct_and_waiting/migration.sql'));
    const policy = read(resolve(POLICIES, 'conduct.sql'));
    expect(policy).not.toMatch(/CREATE POLICY/i);
    for (const table of ['no_show_cases', 'introduction_waits']) {
      expect(migration).toMatch(new RegExp(`BEGIN;[\\s\\S]*ALTER TABLE ${table} ENABLE ROW LEVEL SECURITY;[\\s\\S]*COMMIT;`));
      for (const role of ['PUBLIC', 'anon', 'authenticated']) expect(migration).toContain(`REVOKE ALL ON ${table} FROM ${role};`);
      expect(policy).toContain(`REVOKE ALL ON ${table} FROM PUBLIC, anon, authenticated;`);
    }
  });

  it('문의 표는 만들 때부터 RLS 를 켜고 앱 역할의 권한을 거둔다 — 이메일이 들어 있다', () => {
    const migration = read(resolve(ROOT, 'apps/api/prisma/migrations/20261227000000_suspension_reason_and_inquiries/migration.sql'));
    const policy = read(resolve(POLICIES, 'inquiries.sql'));
    expect(migration).toMatch(/BEGIN;[\s\S]*ALTER TABLE inquiries ENABLE ROW LEVEL SECURITY;[\s\S]*COMMIT;/);
    for (const role of ['PUBLIC', 'anon', 'authenticated']) expect(migration).toContain(`REVOKE ALL ON inquiries FROM ${role};`);
    expect(policy).toContain('REVOKE ALL ON inquiries FROM PUBLIC, anon, authenticated;');
    expect(policy).not.toMatch(/CREATE POLICY/i);
  });

  it('장소 방문 테이블은 생성 시점부터 RLS를 켜고 모바일 역할의 원본 접근 권한을 회수한다', () => {
    const migration = read(resolve(ROOT, 'apps/api/prisma/migrations/20261129000000_verified_venue_feedback/migration.sql'));
    const policy = read(resolve(POLICIES, 'verified_venue_visits.sql'));
    expect(migration).toMatch(/BEGIN;[\s\S]*ALTER TABLE verified_venue_visits ENABLE ROW LEVEL SECURITY;[\s\S]*COMMIT;/);
    for (const role of ['PUBLIC', 'anon', 'authenticated']) {
      expect(migration).toContain(`REVOKE ALL ON verified_venue_visits FROM ${role};`);
    }
    expect(migration).toContain('DELETE FROM public.verified_venue_visits WHERE reviewer_id = NEW.id;');
    expect(migration).toContain("WHEN (NEW.status = 'withdrawn' AND OLD.status IS DISTINCT FROM NEW.status)");
    expect(policy).toContain('REVOKE ALL ON verified_venue_visits FROM PUBLIC, anon, authenticated;');
  });
});
