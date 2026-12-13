# 갈피 대화 에이전트 설계와 구현

- 마지막 갱신: 2026-12-13 · 자리: 로컬(운영자 PC) · Claude

## 목표

`ROADMAP.md` 다음 7번(운영자가 12-12 앞당김: "이제 갈피 에이전트에 대한 전체적인 기획을 하고 만들어보자"). 갈피가 대화를 매 턴 어떻게 이끄는지(수 고르기·텀·맺기·선택지 질문·무료와 구독의 대화 경계·매일 대화 소재·일정 기억·구독 이야기)를 설계하고 서버·앱에 구현한다. 설계: [갈피 대화 에이전트](docs/superpowers/specs/2026-12-13-갈피-대화-에이전트-design.md).

## 지금 상태

- 설계는 12-13 운영자 승인. [서버 구현 계획](docs/superpowers/plans/2026-12-13-갈피-대화-에이전트-서버.md) 13개 작업을 이 브랜치에서 모두 구현했다(운영자: "직접 해")
- 서버가 바뀐 것
  - 사용자 말은 저장하고 바로 돌려준다(`POST v1/galpi/messages` 응답은 `[내 말]` + `status`, `clientId` 필수). 갈피 답은 텀 뒤에 2초 주기 예약 작업(`PendingReplyService`)이 만든다. 앱은 `GET v1/galpi/messages?after=` 와 `GET v1/galpi/status` 로 받는다. 늦은 답(몇 분)만 푸시
  - 이번 수(따라 묻기·옮기기·선택지·반응만·맺기·구독 이야기)는 서버가 순수 함수로 고르고, 모델은 그 수의 말만 쓴다. 직전 신호·짧은 답 연속·첫날 맺기·밤늦은 시간·민감한 이야기 직후를 본다
  - 무료 하루 횟수는 누가 대화를 열었나로 센다. 지금은 `POLICY.galpi.gatheringPeriod = true`(출시 전 모이는 기간)라 세지 않고 구독 이야기도 꺼내지 않는다. N(`freeDailyTurns`)은 `null`
  - 선택지 질문(c1~c4 + "직접 말할래요"), 구독 이야기 버튼(나중에 7일·한동안 묻지 마 30일), 일정 기억(지나면 먼저 말 걸 때 한 번 묻기), 먼저 말 걸기 소재 순서
  - 무료 편지 주 1통, 무료 무시 제재 2주에 1통(앱 모의 상태)
  - 새 마이그레이션 `apps/api/prisma/migrations/20261213000000_galpi_agent` — **DB 에 적용하지 않았다**
- 전체 브랜치 리뷰(새 리뷰어)를 받아 중요 5건을 고쳤다: 답이 앱의 조회 커서 앞에 놓이던 것(`answered_through` 칸 추가, 같은 미적용 마이그레이션), 묶음 경계·빈 묶음, 저장 전 임대 확인, 다섯 사람씩 동시 생성, 갈피가 연 대화가 60분 뒤 닫히던 것. 사소한 10건은 PR 본문에 남겼다
- 확인: API 테스트 703 · 모바일 388 · shared 139 통과, API·모바일 타입 검사 통과, 마이그레이션 SQL 이 스키마 차이와 같음(`prisma migrate diff`)
- 루트 `pnpm typecheck`·`pnpm lint`·`pnpm test` 는 이 브랜치와 무관한 이유로 실패한다(유력 — main 에서 따로 돌리진 않음): admin 타입 검사(`useActionState` 없음, 이 브랜치는 admin 을 고치지 않음), API lint(`eslint.config` 없음), 모바일 `test` 스크립트의 `TZ=` 가 Windows 에서 안 됨(직접 `TZ=Asia/Seoul pnpm exec vitest run` 은 통과)
- 문서 반영: `AGENTS.md`(무료 주 1통·모델 `gpt-6-luna`), 컨셉 v2 3.2·4.3·5.2, 브랜드 3.3·3.6②7, 엔진 설계 모델 줄

## 다음 할 일

1. [어디서든] PR 리뷰 대응(`@codex review` + Claude `/code-review`, DB 구조 변경 포함). 병합은 운영자
2. [어디서든] 운영자 확인 문구: 취향 목록(`prompt/system-prompt.ts` [갈피의 취향]), `GALPI_COPY` 의 `choiceOwn`·`dailyLimitClose`·`dailyLimitAnnounce`·`limitPitch`·`busyReasons`
3. [어디서든] 앱 쪽 — `claude/galpi-first-meeting` 이 합쳐진 뒤 별도 계획: 보낼 때 `clientId`, 짧은 주기 조회(`after`)·`status` 의 "갈피가 적고 있어요", 선택지 버튼, 구독 이야기 카드, 횟수 안내·입력 막기, `freeAnswerMaxChars` 제거. 조회 주기는 전역 요청 제한(분당 60)을 넘지 않게 정한다
4. [로컬에서] DB 적용(별도 승인), 평가 세트를 GPT-6 Luna 로 실제 호출(비용 승인)

## 확인 못 한 것

- GPT-6 Luna 의 한국어 대화 품질·수 지시 따르기·signals 읽기(실측 없음)
- 실제 Postgres 에서의 동작(테스트는 메모리 DB 대역 — 트랜잭션 되돌리기·잠금 없음). 마이그레이션 SQL 은 오프라인으로 만들었다
- 2초 주기 예약 작업의 실제 부하, 실시간 전달·푸시의 실제 동작
- 원가와 무료 하루 횟수 N

## 건드리면 안 되는 것

- `claude/galpi-first-meeting`(PR 전, 첫 만남 화면과 앱↔서버 연결)과 `claude/signup-screens`(PR #13 승인 대기) 브랜치의 일 — 앱 연결을 바꾸는 것은 그 브랜치가 합쳐진 뒤
- 운영 DB·외부 계정·결제·실제 AI 호출(각각 승인 범위)
