-- 가입 연결과 프로필 저장 (docs/superpowers/specs/2026-12-19-가입-연결과-프로필-저장-design.md 5장)
-- dev·운영 적용은 운영자 승인 뒤

-- CreateEnum
CREATE TYPE "ProfileFactSource" AS ENUM ('self', 'galpi', 'verified');

-- 기준 칸 (5.1)
ALTER TABLE "users" ADD COLUMN     "apple_id" TEXT,
ADD COLUMN     "target_age_min" INTEGER,
ADD COLUMN     "target_age_max" INTEGER,
ADD COLUMN     "meeting_areas" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "long_distance" TEXT;

CREATE UNIQUE INDEX "users_apple_id_key" ON "users"("apple_id");

-- 사실 칸 (5.2) — 키는 공유 목록이 정하는 글자로. 지금까지의 행은 갈피가 쓴 것이다
ALTER TABLE "profile_facts" ALTER COLUMN "key" TYPE TEXT USING "key"::TEXT;
DROP TYPE "ProfileFactKey";

ALTER TABLE "profile_facts" ADD COLUMN     "source" "ProfileFactSource" NOT NULL DEFAULT 'galpi',
ADD COLUMN     "verified_at" TIMESTAMP(3),
ADD COLUMN     "verified_level" INTEGER,
ADD COLUMN     "heard_value" TEXT,
ADD COLUMN     "heard_at" TIMESTAMP(3);

-- 사진 순서 (5.5) — 대표가 0, 나머지는 올린 순서
ALTER TABLE "photos" ADD COLUMN     "sort_order" INTEGER NOT NULL DEFAULT 0;

UPDATE "photos" p SET "sort_order" = ranked.rn
FROM (
  SELECT "id", ROW_NUMBER() OVER (PARTITION BY "user_id" ORDER BY "is_main" DESC, "created_at" ASC) - 1 AS rn
  FROM "photos" WHERE "deleted_at" IS NULL
) ranked
WHERE p."id" = ranked."id";
