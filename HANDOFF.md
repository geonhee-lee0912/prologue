# 실제 로그인 준비 — 출시용·개발용 앱 나누기와 카카오·Apple 실제 연결

- 마지막 갱신: 2027-01-02 · 자리: 비어 있음(나중에 로컬에서 이어 받는다)
- 목표: 운영자가 Apple·카카오에 출시용·개발용 앱을 만들었다. 앱을 두 가지로 빌드할 수 있게 하고, 서버와 앱의 카카오·Apple 로그인을 실제로 잇는다

## 지금 상태
- 운영자(2027-01-02): Apple App ID 두 개(Sign in with Apple), 카카오 앱 두 개를 만들었다고 함. 번들 ID 는 추천안(`com.braveshine.prologue` / `com.braveshine.prologue.dev`)으로 가정 — 운영자 확인 전
- 끝남: 서버의 Apple 신원 토큰 실제 확인(`apps/api/src/auth/apple-identity.service.ts`). Apple 공개키로 서명·발급자·받는 앱(`APPLE_AUDIENCES`)·만료를 본다. 공개키는 1시간 보관, 모르는 키면 한 번 다시 받음
- 끝남: 앱 나누기(`apps/mobile/app.config.ts`, `eas.json`). 출시용 '프롤로그' `com.braveshine.prologue` scheme `prologue`, 개발용 '프롤로그 개발' `…prologue.dev` scheme `prologue-dev`·DEV 아이콘. 빌드할 때 `APP_VARIANT=production` 일 때만 출시용, 로컬 실행은 개발용. Expo 는 설정 파일에서 다른 .ts 를 못 불러와 한 파일에 둠
- 어느 서버에 붙는지(`EXPO_PUBLIC_API_BASE_URL`)는 아직 빌드 설정에 넣지 않았다 — 개발 서버·운영 서버 주소가 정해지면 EAS 환경 변수로 넣는다

## 다음 할 일
- [로컬에서] 앱의 카카오·Apple 실제 로그인 — 운영자 결정(2027-01-02): 로그인 연동은 나중에 로컬에서 한다. 그때 정할 것: 카카오 방식(공식 SDK 추천 — 카카오톡 앱으로 바로 로그인, https 서버 주소가 필요 없음), 새 패키지 두 개(`expo-apple-authentication`, `@react-native-seoul/kakao-login`) 설치. 카카오 네이티브 앱 키는 빌드 환경 변수로, 안드로이드 키 해시는 첫 빌드 뒤 카카오 콘솔에 등록
- [어디서든] 기획서 페이지 고치기 — 이 브랜치의 운영자 일 문구와 `claude/spec-screen-fixes` 의 알림창 사진이 갈라져 있어 둘 다 머지된 뒤 한 번에
- [로컬에서] 지금은 `apps/api/.env` 의 `KAKAO_REST_API_KEY` 에 개발용 키만(모드는 mock 그대로). 앱 로그인이 붙은 뒤 `KAKAO_USER_INFO_PROVIDER=real`, `APPLE_IDENTITY_PROVIDER=real`, `APPLE_AUDIENCES=출시용,개발용 번들 ID` 로 바꾸고 실제 휴대폰으로 확인

## 확인 못 한 것
- 클라우드에서 Apple 공개키 주소(appleid.apple.com)에 접속이 막혀 실제 공개키로는 못 돌려 봤다. 시험은 직접 만든 키로 한다
- 카카오 옛 키가 어느 앱 것인지 운영자 확인 결과를 아직 못 들음

## 건드리면 안 되는 것
- 키 값은 어디에도 적지 않는다. `.env` 는 로컬에만
- DB 구조(이번 일은 DB 를 바꾸지 않는다)
