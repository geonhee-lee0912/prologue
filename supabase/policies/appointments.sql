-- =====================================================================
-- supabase/policies/appointments.sql
--
-- 약속과 참석 RLS (docs/superpowers/specs/2026-12-21-약속과-만남-design.md 8장)
--
-- 핵심 원칙:
-- 1. 모바일은 이 표들을 직접 읽지도 쓰지도 않는다. 전부 NestJS 경유 (대화방 DTO 만 나간다)
-- 2. 그래서 정책을 만들지 않고 RLS 만 켠다 → anon·authenticated 는 전부 거부, service role 만 접근
-- 3. 한 사람의 참석 답은 상대에게 가지 않는다 (하드룰 6, AGENTS.md 10.2)
-- =====================================================================

ALTER TABLE appointments ENABLE ROW LEVEL SECURITY;
ALTER TABLE appointment_sides ENABLE ROW LEVEL SECURITY;
