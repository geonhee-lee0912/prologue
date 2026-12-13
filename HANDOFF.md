# 갈피 대화 에이전트 설계와 구현

- 마지막 갱신: 2026-12-13 · 자리: 로컬(운영자 PC) · Claude

## 목표

`ROADMAP.md` 다음 7번의 남은 일 중 "실제 모델 평가". 서버(PR #14, `claude/galpi-agent`)를 실제 GPT-6 Luna 로 호출해 대화 품질·캐시 적중·원가를 잰다. 운영자가 12-13 비용 상한 1달러로 승인했다. 이 브랜치는 `claude/galpi-agent` 에서 땄다 — PR 은 #14 가 합쳐진 뒤 main 으로.

## 지금 상태

- 평가 스크립트 두 개: `apps/api/scripts/galpi-eval.ts`(단발 시나리오 11개, 반복 횟수·토큰·비용 표시), `apps/api/scripts/galpi-eval-dialog.ts`(가상 사용자 여러 턴 — 흉내 DB 에 실제 모델을 붙여 서버 흐름 그대로)
- 1단계(11개×3=33번) 끝: 24/33 통과, 실패 9개는 전부 출력 400 토큰에서 잘려 읽을 수 없는 답(규칙 위반은 0). 진단: 기본 추론이 400 토큰을 다 써 보이는 답이 비는 경우가 있다(`finish=length`, reasoning 400). `reasoning_effort: low` 면 추론 약 100 토큰·3/3 정상. 캐시 적중 84%, 비용 약 $0.008(호출당 $0.00023)
- 결정 대기: 추론 세기를 낮추고(low) 출력 한도를 넉넉히 올릴지 — 운영자 결정 뒤 2단계
- 실행: `apps/api` 에서 `corepack pnpm exec tsx --env-file=.env scripts/<스크립트>.ts` — 키는 `.env` 의 `OPENAI_API_KEY` 를 프로그램이 직접 읽는다

## 다음 할 일

1. [로컬에서] 1단계(11개×3)·2단계(3명×12턴) 실행, 결과 정리
2. [어디서든] 결과로 프롬프트·한도(출력 400 토큰 등) 조정이 필요하면 운영자에게 결정 카드

## 확인 못 한 것

- GPT-6 Luna 가격은 가격 정리 사이트 기준(입력 $0.10/M, 캐시 입력 $0.01/M, 출력 $0.50/M) — OpenAI 공식 페이지 숫자는 직접 확인 못 함
- OpenAI 계정의 무보존·미학습 설정(운영자 확인 필요, 실제 사용자에게 켜기 전)

## 건드리면 안 되는 것

- `claude/galpi-agent`(PR #14 리뷰 중), `claude/galpi-first-meeting`, `claude/signup-screens`
- `.env` 내용 읽기·출력 금지
