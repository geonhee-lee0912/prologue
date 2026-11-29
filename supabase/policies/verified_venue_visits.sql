-- 본인 후기와 익명 집계는 인증된 NestJS 경로에서만 제공한다.
ALTER TABLE verified_venue_visits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON verified_venue_visits FROM PUBLIC, anon, authenticated;
