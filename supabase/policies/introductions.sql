-- =====================================================================
-- supabase/policies/introductions.sql
--
-- 소개 엔진과 편지 테이블 RLS (docs/superpowers/specs/2026-12-21-소개-엔진과-편지-design.md 8장)
--
-- 핵심 원칙:
-- 1. 모바일은 이 테이블을 직접 읽지도 쓰지도 않는다. 전부 NestJS 경유 (편지 DTO 만 나간다)
-- 2. 그래서 정책을 만들지 않고 RLS 만 켠다 → anon·authenticated 는 전부 거부, service role 만 접근
-- 3. 근거 서고 문장·짝 판단 기록·상대 내부 ID 는 사용자에게 가지 않는다 (하드룰 2, AGENTS.md 10.2)
-- =====================================================================

ALTER TABLE introductions ENABLE ROW LEVEL SECURITY;
ALTER TABLE introduction_sides ENABLE ROW LEVEL SECURITY;
ALTER TABLE match_judgements ENABLE ROW LEVEL SECURITY;
