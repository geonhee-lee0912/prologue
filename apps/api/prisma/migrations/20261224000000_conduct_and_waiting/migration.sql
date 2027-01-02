-- 무시·노쇼·기다림 (docs/superpowers/specs/2026-12-22-무시-노쇼-기다림-design.md 9.4). 적용은 운영자 승인 뒤
BEGIN;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "lead_with_story" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "no_show_cases" (
    "id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "appointment_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "triggered_at" TIMESTAMP(3) NOT NULL,
    "noticed_at" TIMESTAMP(3) NOT NULL,
    "appeal_text" TEXT,
    "appeal_at" TIMESTAMP(3),
    "decision" TEXT,
    "decided_at" TIMESTAMP(3),
    "decided_by" TEXT,
    "memo" TEXT,
    "result_noted_at" TIMESTAMP(3),

    CONSTRAINT "no_show_cases_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "introduction_waits" (
    "user_id" UUID NOT NULL,
    "days" INTEGER NOT NULL DEFAULT 0,
    "since_at" TIMESTAMP(3),
    "counted_on" VARCHAR(10),
    "long_since" TIMESTAMP(3),
    "note_days" INTEGER NOT NULL DEFAULT 0,
    "noted_at" TIMESTAMP(3),
    "pass_help_at" TIMESTAMP(3),
    "slow_noted_from" TIMESTAMP(3),
    "last_notice_on" VARCHAR(10),

    CONSTRAINT "introduction_waits_pkey" PRIMARY KEY ("user_id")
);

-- CreateIndex
CREATE INDEX "no_show_cases_appeal_at_idx" ON "no_show_cases"("appeal_at");

-- CreateIndex
CREATE UNIQUE INDEX "no_show_cases_user_id_triggered_at_key" ON "no_show_cases"("user_id", "triggered_at");

-- AddForeignKey
ALTER TABLE "no_show_cases" ADD CONSTRAINT "no_show_cases_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "introduction_waits" ADD CONSTRAINT "introduction_waits_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 새 표 만들기와 앱 역할의 직접 접근 차단은 같은 트랜잭션에 둔다
ALTER TABLE no_show_cases ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON no_show_cases FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON no_show_cases FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON no_show_cases FROM authenticated;
  END IF;
END;
$$;
ALTER TABLE introduction_waits ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON introduction_waits FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON introduction_waits FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON introduction_waits FROM authenticated;
  END IF;
END;
$$;

COMMIT;
