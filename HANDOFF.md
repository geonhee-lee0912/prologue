# 실제 로그인 준비 — 출시용·개발용 앱 나누기와 카카오·Apple 실제 연결

- 마지막 갱신: 2027-01-02 · 자리: Claude 클라우드 세션
- 목표: 운영자가 Apple·카카오에 출시용·개발용 앱을 만들었다. 앱을 두 가지로 빌드할 수 있게 하고, 서버와 앱의 카카오·Apple 로그인을 실제로 잇는다

## 지금 상태
- 운영자(2027-01-02): Apple App ID 두 개(Sign in with Apple), 카카오 앱 두 개를 만들었다고 함. 번들 ID 는 추천안(`com.braveshine.prologue` / `com.braveshine.prologue.dev`)으로 가정 — 운영자 확인 전
- 끝남: 서버의 Apple 신원 토큰 실제 확인(`apps/api/src/auth/apple-identity.service.ts`). Apple 공개키로 서명·발급자·받는 앱(`APPLE_AUDIENCES`)·만료를 본다. 공개키는 1시간 보관, 모르는 키면 한 번 다시 받음
- 끝남: 앱 나누기(`apps/mobile/app.config.ts`, `eas.json`). 출시용 '프롤로그' `com.braveshine.prologue` scheme `prologue`, 개발용 '프롤로그 개발' `…prologue.dev` scheme `prologue-dev`·DEV 아이콘. 빌드할 때 `APP_VARIANT=production` 일 때만 출시용, 로컬 실행은 개발용. Expo 는 설정 파일에서 다른 .ts 를 못 불러와 한 파일에 둠
- 어느 서버에 붙는지(`EXPO_PUBLIC_API_BASE_URL`)는 아직 빌드 설정에 넣지 않았다 — 개발 서버·운영 서버 주소가 정해지면 EAS 환경 변수로 넣는다

## 다음 할 일
- [어디서든] 앱의 카카오·Apple 실제 로그인 — 새 패키지가 필요해 운영자 확인 뒤
- [로컬에서] `apps/api/.env` 에 카카오 개발용 REST API 키, `APPLE_IDENTITY_PROVIDER=real`·`APPLE_AUDIENCES` 를 넣고 실제 휴대폰으로 로그인 확인

## 확인 못 한 것
- 클라우드에서 Apple 공개키 주소(appleid.apple.com)에 접속이 막혀 실제 공개키로는 못 돌려 봤다. 시험은 직접 만든 키로 한다
- 카카오 옛 키가 어느 앱 것인지 운영자 확인 결과를 아직 못 들음

## 건드리면 안 되는 것
- 키 값은 어디에도 적지 않는다. `.env` 는 로컬에만
- DB 구조(이번 일은 DB 를 바꾸지 않는다)
