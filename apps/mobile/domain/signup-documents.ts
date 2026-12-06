export const signupDocuments = {
  terms: {
    required: true,
    title: '서비스 이용약관',
    summary: '프롤로그의 이용 기준과 회원 간에 지켜야 할 약속을 안내하는 항목이에요.',
  },
  privacy: {
    required: true,
    title: '개인정보 수집·이용 동의',
    summary: '가입과 본인·성인 확인을 위해 어떤 정보를 수집하고 사용하는지 안내하는 항목이에요.',
  },
  sensitive: {
    required: true,
    title: '민감정보 처리 동의',
    summary: '갈피와 이야기하다 보면 종교·건강처럼 민감한 이야기가 나올 수 있어요. 그런 내용을 어떻게 다루는지 알려 드려요.',
    sections: [
      { title: '갈피와의 대화', body: '대화에서 내가 직접 언급한 종교, 건강, 정치적 견해 등의 정보를 갈피가 답변하는 데 사용해요. 민감한 이야기를 꺼낼 필요는 없어요. 대화 원문은 소개 상대에게 보이지 않아요.' },
      { title: '국외 AI 업체로 보내는 것', body: '갈피의 답을 만들려고 대화를 이름·연락처를 지운 채 미국의 OpenAI에 맡겨 처리해요. 맡기는 항목과 보관 기간은 개인정보 처리방침에 적어요.' },
      { title: '프로필에 종교를 등록할 때', body: '종교는 등록하지 않아도 가입하고 갈피와 대화할 수 있어요. 프로필에서 직접 종교를 고르고 ‘동의하고 저장’을 눌렀을 때만 저장해요. 소개 편지에는 싣지 않아요.' },
    ],
  },
  advertising: {
    required: false,
    title: '광고성 메시지 수신 동의',
    summary: '프롤로그의 이벤트와 혜택 소식을 앱 푸시로 받아요. 동의하지 않아도 가입하고 소개를 받을 수 있어요.',
  },
} as const;

export type SignupDocument = keyof typeof signupDocuments;
export const signupDocumentIds = Object.keys(signupDocuments) as SignupDocument[];
