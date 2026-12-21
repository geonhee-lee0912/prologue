-- AlterTable
ALTER TABLE "person_messages" ADD COLUMN     "appointment_id" TEXT,
ADD COLUMN     "kind" TEXT NOT NULL DEFAULT 'text';

-- CreateTable
CREATE TABLE "appointments" (
    "id" TEXT NOT NULL,
    "introduction_id" TEXT NOT NULL,
    "proposer_id" UUID NOT NULL,
    "client_id" TEXT NOT NULL,
    "when" TIMESTAMPTZ(3) NOT NULL,
    "place" VARCHAR(60) NOT NULL,
    "address" VARCHAR(120),
    "venue_id" VARCHAR(128),
    "status" TEXT NOT NULL DEFAULT 'pending',
    "reply_to_id" TEXT,
    "revision_of_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "decided_at" TIMESTAMP(3),

    CONSTRAINT "appointments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "appointment_sides" (
    "appointment_id" TEXT NOT NULL,
    "user_id" UUID NOT NULL,
    "asked_at" TIMESTAMP(3),
    "attendance" TEXT,
    "answered_at" TIMESTAMP(3),

    CONSTRAINT "appointment_sides_pkey" PRIMARY KEY ("appointment_id","user_id")
);

-- CreateIndex
CREATE INDEX "appointments_introduction_id_idx" ON "appointments"("introduction_id");

-- CreateIndex
CREATE INDEX "appointments_status_when_idx" ON "appointments"("status", "when");

-- CreateIndex
CREATE UNIQUE INDEX "appointments_proposer_id_client_id_key" ON "appointments"("proposer_id", "client_id");

-- CreateIndex
CREATE INDEX "appointment_sides_user_id_asked_at_idx" ON "appointment_sides"("user_id", "asked_at");

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_introduction_id_fkey" FOREIGN KEY ("introduction_id") REFERENCES "introductions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointments" ADD CONSTRAINT "appointments_proposer_id_fkey" FOREIGN KEY ("proposer_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_sides" ADD CONSTRAINT "appointment_sides_appointment_id_fkey" FOREIGN KEY ("appointment_id") REFERENCES "appointments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "appointment_sides" ADD CONSTRAINT "appointment_sides_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

