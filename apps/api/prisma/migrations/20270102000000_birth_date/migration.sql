-- 생년월일 — 만 나이 계산에만 쓴다 (운영자 결정 2027-01-02). 이 칸이 생기기 전 가입한 사람은 비어 있고 태어난 해로 센다. 적용은 운영자 승인 뒤
BEGIN;

-- AlterTable
ALTER TABLE "users" ADD COLUMN     "birth_date" DATE;

COMMIT;
