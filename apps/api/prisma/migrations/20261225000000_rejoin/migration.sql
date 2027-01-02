-- 탈퇴와 재가입 (운영자 결정 2026-12-25, docs/superpowers/specs/2026-12-25-조사-재가입-제한-기간.md). 적용은 운영자 승인 뒤
BEGIN;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "rejoined_from_id" UUID;

-- CreateTable
CREATE TABLE "rejoin_blocks" (
    "ci_hash" TEXT NOT NULL,
    "since" TIMESTAMP(3) NOT NULL,
    "until" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "rejoin_blocks_pkey" PRIMARY KEY ("ci_hash")
);

-- CreateIndex
CREATE INDEX "rejoin_blocks_until_idx" ON "rejoin_blocks"("until");

-- CreateIndex
CREATE UNIQUE INDEX "users_rejoined_from_id_key" ON "users"("rejoined_from_id");

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_rejoined_from_id_fkey" FOREIGN KEY ("rejoined_from_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- 이미 탈퇴한 계정도 로그인 계정과 번호를 놓아 다시 가입할 수 있게 한다
UPDATE "users" SET "kakao_id" = NULL, "apple_id" = NULL, "phone_hash" = 'withdrawn:' || "id" WHERE "status" = 'withdrawn';

-- 앱에서 직접 읽지도 쓰지도 않는다
ALTER TABLE rejoin_blocks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON rejoin_blocks FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON rejoin_blocks FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON rejoin_blocks FROM authenticated;
  END IF;
END;
$$;

COMMIT;
