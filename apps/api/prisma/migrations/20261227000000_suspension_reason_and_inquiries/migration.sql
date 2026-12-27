-- 정지 사유와 문의 (운영자 결정 2026-12-27). 적용은 운영자 승인 뒤
BEGIN;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "suspension_reason" TEXT;

-- CreateTable
CREATE TABLE "inquiries" (
    "id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "kind" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "answered_at" TIMESTAMP(3),
    "answered_by" TEXT,
    "memo" TEXT,

    CONSTRAINT "inquiries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "inquiries_answered_at_created_at_idx" ON "inquiries"("answered_at", "created_at");

-- CreateIndex
CREATE INDEX "inquiries_user_id_created_at_idx" ON "inquiries"("user_id", "created_at");

-- AddForeignKey
ALTER TABLE "inquiries" ADD CONSTRAINT "inquiries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 이메일이 들어 있다 — 표를 만들 때부터 앱에서 직접 읽지도 쓰지도 못하게 한다
ALTER TABLE inquiries ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON inquiries FROM PUBLIC;
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    REVOKE ALL ON inquiries FROM anon;
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    REVOKE ALL ON inquiries FROM authenticated;
  END IF;
END;
$$;

COMMIT;
