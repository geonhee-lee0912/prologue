-- =====================================================================
-- supabase/policies/conduct.sql
--
-- 노쇼 사안과 기다림 표 RLS (docs/superpowers/specs/2026-12-22-무시-노쇼-기다림-design.md 9.4)
--
-- 모바일은 이 표를 직접 읽지도 쓰지도 않는다. 정책 없이 RLS 만 켠다 → anon·authenticated 전부 거부.
-- 본인에게도 근거 약속·시각·횟수·운영자 메모는 가지 않는다 (AGENTS.md 10.2)
-- =====================================================================

ALTER TABLE no_show_cases ENABLE ROW LEVEL SECURITY;
ALTER TABLE introduction_waits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON no_show_cases FROM PUBLIC, anon, authenticated;
REVOKE ALL ON introduction_waits FROM PUBLIC, anon, authenticated;
