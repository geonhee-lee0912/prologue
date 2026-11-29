-- 검토용. 서버에서 확인한 방문 한 건에만 후기를 쓸 수 있다.
BEGIN;

CREATE TABLE "verified_venue_visits" (
  "appointment_id" VARCHAR(128) NOT NULL,
  "reviewer_id" UUID NOT NULL REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  "venue_id" VARCHAR(128) NOT NULL,
  "visited_at" TIMESTAMPTZ(3) NOT NULL,
  "tags" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  "use_for_recommendations" BOOLEAN NOT NULL DEFAULT FALSE,
  PRIMARY KEY ("reviewer_id", "appointment_id"),
  CHECK ("appointment_id" <> '' AND "venue_id" <> ''),
  CHECK (NOT "use_for_recommendations" OR cardinality("tags") > 0),
  CHECK (
    array_position("tags", NULL) IS NULL
    AND "tags" <@ ARRAY['quiet','lively','roomy','close_seats','easy_access','hard_to_find']::TEXT[]
    AND cardinality("tags") =
      (("tags" && ARRAY['quiet','lively']::TEXT[])::integer
      + ("tags" && ARRAY['roomy','close_seats']::TEXT[])::integer
      + ("tags" && ARRAY['easy_access','hard_to_find']::TEXT[])::integer)
  )
);
CREATE INDEX "verified_venue_feedback_summary_idx"
  ON "verified_venue_visits" ("venue_id", "use_for_recommendations", "reviewer_id", "visited_at");
-- 새 테이블 생성과 직접 접근 차단은 같은 트랜잭션에 둔다.
ALTER TABLE verified_venue_visits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON verified_venue_visits FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON verified_venue_visits FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON verified_venue_visits FROM authenticated;
  END IF;
END;
$$;

-- 회원 탈퇴는 users 행의 물리 삭제 대신 상태 변경이다. 보관할 이유가 없는 방문·후기도 함께 지운다.
CREATE FUNCTION public.purge_withdrawn_venue_visits() RETURNS trigger
LANGUAGE plpgsql AS $$
BEGIN
  DELETE FROM public.verified_venue_visits WHERE reviewer_id = NEW.id;
  RETURN NEW;
END;
$$;
CREATE TRIGGER purge_withdrawn_venue_visits
  AFTER UPDATE OF status ON public.users FOR EACH ROW
  WHEN (NEW.status = 'withdrawn' AND OLD.status IS DISTINCT FROM NEW.status)
  EXECUTE FUNCTION public.purge_withdrawn_venue_visits();
COMMIT;
