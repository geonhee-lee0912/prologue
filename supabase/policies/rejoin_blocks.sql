-- =====================================================================
-- supabase/policies/rejoin_blocks.sql
--
-- 정지된 채 탈퇴한 사람의 재가입을 막는 기록 RLS (운영자 결정 2026-12-25).
--
-- 모바일·관리자 앱은 이 표를 직접 읽지도 쓰지도 않는다. 정책 없이 RLS 만 켠다 → anon·authenticated 전부 거부.
-- =====================================================================

ALTER TABLE rejoin_blocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON rejoin_blocks FROM PUBLIC, anon, authenticated;
