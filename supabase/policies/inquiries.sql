-- =====================================================================
-- supabase/policies/inquiries.sql
--
-- 문의 RLS (운영자 결정 2026-12-27). 답을 받을 이메일이 들어 있다.
--
-- 모바일·관리자 앱은 이 표를 직접 읽지도 쓰지도 않는다. 정책 없이 RLS 만 켠다 → anon·authenticated 전부 거부.
-- =====================================================================

ALTER TABLE inquiries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON inquiries FROM PUBLIC, anon, authenticated;
