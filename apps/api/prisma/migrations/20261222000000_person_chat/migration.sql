-- AlterTable
ALTER TABLE "reports" ADD COLUMN     "introduction_id" TEXT;

-- AlterTable
ALTER TABLE "introductions" ADD COLUMN     "connected_at" TIMESTAMP(3),
ADD COLUMN     "end_reason" TEXT,
ADD COLUMN     "ended_at" TIMESTAMP(3),
ADD COLUMN     "ended_by" UUID,
ADD COLUMN     "first_message_at" TIMESTAMP(3),
ADD COLUMN     "first_message_by" UUID,
ADD COLUMN     "outcome" TEXT,
ADD COLUMN     "outcome_at" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "introduction_sides" ADD COLUMN     "left_at" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "person_messages" (
    "id" TEXT NOT NULL,
    "introduction_id" TEXT NOT NULL,
    "sender_id" UUID NOT NULL,
    "body" TEXT NOT NULL,
    "client_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "person_messages_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "person_messages_introduction_id_created_at_idx" ON "person_messages"("introduction_id", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "person_messages_sender_id_client_id_key" ON "person_messages"("sender_id", "client_id");

-- AddForeignKey
ALTER TABLE "person_messages" ADD CONSTRAINT "person_messages_introduction_id_fkey" FOREIGN KEY ("introduction_id") REFERENCES "introductions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "person_messages" ADD CONSTRAINT "person_messages_sender_id_fkey" FOREIGN KEY ("sender_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

