-- =====================================================================
-- supabase/policies/person_messages.sql
--
-- 사람과의 대화 메시지 RLS (docs/superpowers/specs/2026-12-21-사람과의-대화-design.md 8장)
--
-- 핵심 원칙:
-- 1. 모바일은 이 표를 직접 읽지도 쓰지도 않는다. 전부 NestJS 경유 (대화방 DTO 만 나간다)
-- 2. 그래서 정책을 만들지 않고 RLS 만 켠다 → anon·authenticated 는 전부 거부, service role 만 접근
-- 3. 메시지는 AI 에 보내지 않고, 상대의 내부 ID 는 사용자에게 가지 않는다 (AGENTS.md 10.2)
-- =====================================================================

ALTER TABLE person_messages ENABLE ROW LEVEL SECURITY;
