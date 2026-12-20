# 소개·만남 단계 — 소개 편지·상대와의 대화·만남 화면의 세부 구성과 실제 연결. 상대 선정·수락·만남 이후 피드백을 포함한다. 근거: 갈피 AI 엔진 설계 2.4

- 마지막 갱신: 2026-12-21 · 자리: 로컬 Windows (Claude)

## 목표
상대 선정 → 소개 편지 → 수락 → 사람과의 대화 → 만남 → 만남 뒤 이야기까지, 지금 예시로만 있는 흐름을 실제 서버와 잇는다.

## 지금 상태
- ① 소개 엔진·편지: 설계 승인(12-21, `docs/superpowers/specs/2026-12-21-소개-엔진과-편지-design.md`), 계획 `docs/superpowers/plans/2026-12-21-소개-엔진과-편지.md`
- 계획 Task 1~8 구현·커밋 끝(공유 계약 → DB 구조 파일 → 거르기 규칙·갈피 짝 판단 → 매시 회차 → 편지 API → 가상 회원 스크립트 → 앱 연결). API·공유·앱 테스트와 타입 검사 통과
- 마이그레이션 `apps/api/prisma/migrations/20261221000000_introductions` 는 파일만 있고 어느 DB 에도 적용 안 됨
- 브랜치 전체 리뷰(새 눈) 진행 중

## 다음 할 일
- [어디서든] 브랜치 전체 리뷰 결과 반영(한 번, TDD)
- [로컬에서] Task 9 — dev DB 적용은 운영자 승인 뒤(`prisma migrate deploy`, `pnpm db:rls`). 그다음 `scripts/dev-intro.ts seed`·`run`(dev 만, `.env` 에 `INTRODUCTIONS_OPEN=true` 는 운영자가)으로 가상 회원 편지를 만들고 앱 미리보기로 처음부터 끝까지 확인
- [어디서든] 마무리 — ROADMAP·BACKLOG 갱신(②~④, 사진 분석, 인증 필터, 실제 AI 평가), 이 파일 지우고 PR, `@codex review` + Claude 리뷰

## 확인 못 한 것
- 실제 Postgres 에서 동시 요청(수락 두 번·공개와 넘김 겹침) — 테스트용 가짜 DB 는 격리가 없다
- 실제 AI(GPT-6 Luna)로 짝 판단·편지 문장 품질 — 로컬 mock 으로만 확인
- 편지 문구 초안(`GALPI_COPY.letter`) 운영자 확인 전

## 건드리면 안 되는 것
- 운영 DB·외부 업체 계정. DB 구조 변경은 승인 뒤 dev DB 만
