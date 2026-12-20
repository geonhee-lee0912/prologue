-- CreateEnum
CREATE TYPE "IntroductionStatus" AS ENUM ('open', 'connected', 'passed', 'expired');

-- AlterEnum
ALTER TYPE "GalpiMessageKind" ADD VALUE 'letter';

-- AlterEnum
ALTER TYPE "LlmPurpose" ADD VALUE 'match';

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "introductions_paused" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "galpi_messages" ADD COLUMN     "introduction_id" TEXT;

-- CreateTable
CREATE TABLE "introductions" (
    "id" TEXT NOT NULL,
    "user_a_id" UUID NOT NULL,
    "user_b_id" UUID NOT NULL,
    "status" "IntroductionStatus" NOT NULL DEFAULT 'open',
    "sent_at" TIMESTAMP(3) NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "closed_at" TIMESTAMP(3),
    "closed_reason" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "introductions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "introduction_sides" (
    "id" TEXT NOT NULL,
    "introduction_id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "why" TEXT,
    "off_preference" TEXT,
    "ground_claim_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "stories" JSONB NOT NULL DEFAULT '[]',
    "shared_at" TIMESTAMP(3),
    "answer" TEXT,
    "answered_at" TIMESTAMP(3),
    "reminded" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "introduction_sides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "match_judgements" (
    "id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "judged_at" TIMESTAMP(3) NOT NULL,
    "result" TEXT NOT NULL,
    "introduction_id" TEXT,

    CONSTRAINT "match_judgements_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "introductions_user_b_id_idx" ON "introductions"("user_b_id");

-- CreateIndex
CREATE INDEX "introductions_status_expires_at_idx" ON "introductions"("status", "expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "introductions_user_a_id_user_b_id_key" ON "introductions"("user_a_id", "user_b_id");

-- CreateIndex
CREATE INDEX "introduction_sides_user_id_idx" ON "introduction_sides"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "introduction_sides_introduction_id_user_id_key" ON "introduction_sides"("introduction_id", "user_id");

-- CreateIndex
CREATE INDEX "match_judgements_user_id_judged_at_idx" ON "match_judgements"("user_id", "judged_at");

-- AddForeignKey
ALTER TABLE "galpi_messages" ADD CONSTRAINT "galpi_messages_introduction_id_fkey" FOREIGN KEY ("introduction_id") REFERENCES "introductions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "introductions" ADD CONSTRAINT "introductions_user_a_id_fkey" FOREIGN KEY ("user_a_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "introductions" ADD CONSTRAINT "introductions_user_b_id_fkey" FOREIGN KEY ("user_b_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "introduction_sides" ADD CONSTRAINT "introduction_sides_introduction_id_fkey" FOREIGN KEY ("introduction_id") REFERENCES "introductions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "introduction_sides" ADD CONSTRAINT "introduction_sides_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_judgements" ADD CONSTRAINT "match_judgements_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "match_judgements" ADD CONSTRAINT "match_judgements_introduction_id_fkey" FOREIGN KEY ("introduction_id") REFERENCES "introductions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

