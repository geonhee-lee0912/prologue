/**
 * 운영자가 할 일 — 계약·등록·법률 확인처럼 개발로 끝나지 않는 일. 오래 걸리는 것부터.
 * on 에 적은 화면에도 함께 보인다. 금액과 사업 숫자는 적지 않는다.
 */
export default [
  { title: '변호사 확인', what: '환불 규칙, 무시했을 때 연결권을 쓰는 조건, 민감정보 동의를 꼭 받는 것, 기록 보관 기간을 묻습니다. 물을 것은 환불 조사 문서 끝에 모아 두었습니다.',
    why: '답에 따라 약관과 결제 화면이 달라집니다. 정지된 사람의 재가입을 3년 막는 것과 정할 것 30번도 이 답이 필요합니다.', when: '결제를 만들기 전', on: ['membership', 'consent', 'withdraw', 'slowed'], from: 'BACKLOG 8, 환불 조사' },
  { title: '약관과 개인정보 처리방침 확정', what: '초안은 제가 씁니다. 읽고 확정해 주셔야 합니다. 국외 AI 업체에 맡기는 것과 AI가 소개를 정하는 기준도 들어갑니다.',
    why: '지금 받는 동의는 "초안"이라고 남습니다. 처리방침 없이는 실제 AI를 켜지 않기로 했습니다.', when: '실제 AI를 켜기 전', on: ['consent', 'consent-document', 'help'], from: 'BACKLOG 10·12' },
  { title: '본인인증 업체 계약', what: '포트원으로 휴대폰 본인인증을 신청하고 인증 업체를 고릅니다.',
    why: '계약 전에는 출시 앱에서 "본인인증 준비 중"만 나와 아무도 가입할 수 없습니다.', when: '출시 전', on: ['identity'], from: 'BACKLOG 12' },
  { title: '조건 인증 업체 계약', what: '11월에 고른 에이픽과 재직, 소득, 얼굴 대조 인증을 계약합니다. 비용 승인이 필요합니다.',
    why: '계약 전에는 조건으로 거르는 기능과 얼굴 인증이 움직이지 않습니다.', when: '조건 필터를 켜기 전', on: ['conditions', 'verifications'], from: 'BACKLOG 12, 결정 2026-11-29 에이픽 선택 인증' },
  { title: '데이팅 광고 허가', what: 'Meta의 사전 허가와 Google의 데이팅 광고 인증을 신청합니다.',
    why: '허가가 없으면 광고를 할 수 없고 심사에 시간이 듭니다. 출시는 광고로 사람을 모으는 것부터입니다.', when: '광고를 시작하기 전', on: ['gathering'], from: 'BACKLOG 8, 여성 유입 조사 4' },
  { title: 'Apple 개발자 등록', what: 'Apple 개발자 계정을 만들고 Apple 로그인을 켭니다.',
    why: 'Apple로 계속하기 버튼, 아이폰 앱 배포, 아이폰 결제에 모두 필요합니다.', when: '아이폰에서 시험하기 전', on: ['login'], from: 'BACKLOG 12' },
  { title: '카카오 로그인 등록과 키 교체', what: '카카오 개발자 콘솔에 앱 주소를 등록하고, 예전 키를 새로 발급받습니다.',
    why: '예전 키가 공개 저장소의 옛 기록에 남아 있습니다.', when: '카카오 로그인을 켜기 전', on: ['login'], from: 'BACKLOG 5·6·9' },
  { title: '스토어 상품 등록', what: '정할 것 28번에서 정한 가격으로 구독과 연결권을 App Store와 Google Play에 올립니다.',
    why: '앱의 금액 자리는 스토어 가격을 받아 와서 채웁니다.', when: '가격을 정한 뒤', on: ['shop', 'membership', 'connection-ticket'], from: 'BACKLOG 12' },
  { title: 'AI 업체 설정 확인', what: 'OpenAI에서 대화를 학습에 쓰지 않고 남기지 않는 설정을 확인합니다.',
    why: '대화에 민감한 이야기가 섞일 수 있습니다.', when: '실제 AI를 켜기 전', on: ['galpi-chat'], from: 'BACKLOG 10, AGENTS.md 10.2c' },
  { title: '실제 AI 시험 비용 승인', what: '갈피의 대화, 짝 고르기, 편지 문장을 실제 AI로 시험하고 비용을 잽니다. 시작하기 전에 예상 비용을 알려 드립니다.',
    why: '정할 것 28번과 29번이 이 결과를 기다립니다.', when: '이 기획서를 읽은 뒤 바로 할 수 있습니다', on: ['galpi-chat', 'letter'], from: 'BACKLOG 10·13' },
  { title: '소개를 여는 비율 넣기', what: '가입한 사람이 모이는 정도를 비율로 넣습니다. 100%가 되면 소개가 열립니다.',
    why: '넣는 화면이 운영 도구에 아직 없어 먼저 만들어야 합니다.', when: '사람을 모으는 동안', on: ['gathering', 'admin-dashboard'], from: '컨셉 v2 8, BACKLOG 12' },
  { title: '신고, 만남 사정, 문의에 답하기', what: '운영 도구에서 신고와 사정 글을 읽고 정합니다. 문의는 읽고 이메일로 답한 뒤 표시합니다. 소개 결정에 대한 설명 요청도 문의로 옵니다.',
    why: '소개는 AI가 하지만 이의가 있는 일은 사람이 봐야 합니다. 설명 요청은 법에서 정한 창구입니다.', when: '출시 뒤 계속', on: ['admin-reports', 'admin-appeals', 'admin-inquiries', 'inquiry'], from: 'AGENTS.md 하드룰 7과 10.2d' },
];
