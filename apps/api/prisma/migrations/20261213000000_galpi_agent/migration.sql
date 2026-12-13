-- CreateEnum
CREATE TYPE "GalpiThreadOpener" AS ENUM ('galpi', 'user');

-- AlterTable
ALTER TABLE "galpi_states" ADD COLUMN     "answered_through" TIMESTAMP(3),
ADD COLUMN     "day_batches" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "day_free_used" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "day_key" TEXT,
ADD COLUMN     "first_day_closed_at" TIMESTAMP(3),
ADD COLUMN     "follow_up_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "galpi_question_streak" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "last_signals" JSONB,
ADD COLUMN     "limit_announced_at" TIMESTAMP(3),
ADD COLUMN     "pitch_last_at" TIMESTAMP(3),
ADD COLUMN     "pitch_rest_until" TIMESTAMP(3),
ADD COLUMN     "reply_choice_answer" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "reply_due_at" TIMESTAMP(3),
ADD COLUMN     "reply_tier" TEXT,
ADD COLUMN     "short_answer_streak" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "thread_at" TIMESTAMP(3),
ADD COLUMN     "thread_opener" "GalpiThreadOpener",
ADD COLUMN     "turns_since_choice" INTEGER NOT NULL DEFAULT 99;

-- AlterTable
ALTER TABLE "galpi_messages" ADD COLUMN     "client_id" TEXT;

-- CreateTable
CREATE TABLE "galpi_schedules" (
    "id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "what" TEXT NOT NULL,
    "due_from" DATE NOT NULL,
    "due_to" DATE NOT NULL,
    "asked_at" TIMESTAMP(3),
    "source_message_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "galpi_schedules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "galpi_schedules_user_id_due_to_idx" ON "galpi_schedules"("user_id", "due_to");

-- CreateIndex
CREATE INDEX "galpi_states_reply_due_at_idx" ON "galpi_states"("reply_due_at");

-- CreateIndex
CREATE UNIQUE INDEX "galpi_messages_user_id_client_id_key" ON "galpi_messages"("user_id", "client_id");

-- AddForeignKey
ALTER TABLE "galpi_schedules" ADD CONSTRAINT "galpi_schedules_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "galpi_schedules" ADD CONSTRAINT "galpi_schedules_source_message_id_fkey" FOREIGN KEY ("source_message_id") REFERENCES "galpi_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

