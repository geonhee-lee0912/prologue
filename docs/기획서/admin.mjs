/**
 * 운영 도구 — 화면·상태·규칙·정할 것. 적는 법은 letters.mjs 와 같다.
 *
 * 컴퓨터 화면이라 wide 를 켠다. 앱이 아니라 apps/admin 을 가짜 응답으로 띄워 찍으므로 scripts/spec/capture.mjs 로는 찍지 않는다.
 * shot: open 주소 · expect 보여야 할 글 · empty 빈 목록 · tap 누를 글 · signedOut 로그인 전 · wrong 틀린 비밀번호
 */
const V2 = '컨셉 v2';
const WAIT = '무시·노쇼·기다림 설계';
const RULES = 'AGENTS.md';

export default {
  wide: true,
  lead: '운영자가 컴퓨터에서 쓰는 화면입니다. 소개는 갈피가 하고, 사람은 신고, 만남 소명, 문의처럼 이의가 있는 일만 읽습니다.',
  flow: ['로그인', '대시보드', '신고 · 만남 소명 · 문의 · 회원 · 검수'],
  screens: [
    {
      id: 'admin-login', title: '운영자 로그인', path: '운영 도구 › 로그인',
      about: '운영자 이메일과 비밀번호로 들어갑니다. 회원 계정과는 따로입니다.',
      rules: [
        { text: '로그인하지 않으면 다른 화면을 열 수 없습니다.', status: 'done', from: '코드 확인' },
        { text: '운영자에는 세 등급이 있지만 지금은 이름만 다르고 할 수 있는 일이 모두 같습니다.', status: 'todo', from: '코드 확인' },
      ],
      states: [
        { id: 'form', name: '로그인', shot: { open: '/login', signedOut: true, expect: '프롤로그 운영자' }, note: '처음 열리는 화면입니다.' },
        { id: 'wrong', name: '틀린 비밀번호', shot: { open: '/login', signedOut: true, wrong: true, expect: '올바르지 않습니다' }, note: '이메일과 비밀번호 중 무엇이 틀렸는지는 알리지 않습니다.' },
      ],
    },
    {
      id: 'admin-dashboard', title: '대시보드', path: '운영 도구',
      about: '다섯 가지 일로 들어가는 첫 화면입니다.',
      rules: [
        { text: '만남 소명과 문의만 기다리는 건수를 보여 줍니다. 처리 안 된 신고 건수는 들어가 봐야 압니다.', status: 'todo', from: '코드 확인' },
        { text: '출시 전에 모인 사람 수를 적는 화면은 아직 없습니다.', status: 'todo', from: 'BACKLOG 12' },
      ],
      states: [{ id: 'home', name: '첫 화면', shot: { open: '/dashboard', expect: '기다리는 사정 2건' }, note: '기다리는 사정과 문의가 있으면 카드에 건수가 보입니다.' }],
    },
    {
      id: 'admin-appeals', title: '만남 소명 목록', path: '대시보드 › 만남 소명',
      about: '만남에 나오지 않았다는 안내를 받은 사람이 보낸 사정이 모입니다. 소개를 멈추기 전에 사람이 읽는 자리입니다.',
      rules: [
        { text: '본인이 사정을 보낸 것만 올라옵니다. 보내지 않은 사람은 예정대로 멈춥니다.', status: 'done', from: `${WAIT} 5.2` },
        { text: '기다리는 사정은 오래된 것부터 보입니다.', status: 'done', from: '코드 확인' },
      ],
      states: [
        { id: 'waiting', name: '기다리는 사정', shot: { open: '/no-show', expect: '기다리는 사정 2건' }, note: '목록에는 때만 보이고 글은 열어야 읽습니다.' },
        { id: 'decided', name: '결정한 것', shot: { open: '/no-show?status=decided', expect: '예정대로 멈춤' }, note: '받아들였는지, 예정대로 멈췄는지 남습니다.' },
        { id: 'empty', name: '없을 때', shot: { open: '/no-show', empty: true, expect: '표시할 사정이 없어요.' }, note: '평소 모습입니다.' },
      ],
    },
    {
      id: 'admin-appeal', title: '만남 소명 읽기', path: '만남 소명 › 읽기',
      about: '보낸 사정과 근거가 된 약속을 보고 받아들일지 정합니다.',
      rules: [
        { text: '누가 알렸는지와 두 사람의 대화는 운영자에게도 보이지 않습니다.', status: 'done', from: `${WAIT} 5.2` },
        { text: '건강 같은 민감한 말과 연락처는 가려진 채 저장됩니다. 가려진 자리만 보고 받아들여도 됩니다.', status: 'done', from: `${WAIT} 5.2` },
        { text: '결정은 한 번만 할 수 있습니다. 둘이 동시에 눌러도 먼저 온 것만 남습니다.', status: 'done', from: '코드 확인' },
        { text: '보낸 사정 글은 결정하고 180일 뒤 지웁니다. 이 기간은 임시 값입니다.', status: 'done', from: `${WAIT} 8` },
      ],
      states: [
        { id: 'read', name: '결정하기 전', shot: { open: '/no-show/n1', expect: '결정하기' }, note: '확실하지 않으면 받아들이라고 화면이 먼저 말합니다.' },
        { id: 'done', name: '결정한 뒤', shot: { open: '/no-show/n3', expect: '받아들임' }, note: '결정과 메모가 남고 바꿀 수 없습니다.' },
      ],
    },
    {
      id: 'admin-inquiries', title: '문의 목록', path: '대시보드 › 문의',
      about: '앱에서 보낸 문의가 모입니다. 서비스 이용 문의와 계정 정지 문의 두 가지입니다. 소개 결정에 대한 설명 요청도 서비스 이용 문의로 옵니다.',
      rules: [
        { text: '기다리는 문의는 오래된 것부터 보입니다. 목록에는 종류와 때만 보이고 글과 이메일은 열어야 보입니다.', status: 'done', from: '운영자 2026-12-27의 뜻을 따름' },
        { text: '문의가 들어와도 운영자에게 알림이 가지 않습니다. 들어가 봐야 압니다.', status: 'todo', from: '코드 확인' },
      ],
      states: [
        { id: 'waiting', name: '기다리는 문의', shot: { open: '/inquiries', expect: '기다리는 문의 3건' }, note: '"읽기"를 누르면 글이 열립니다.' },
        { id: 'empty', name: '없을 때', shot: { open: '/inquiries', empty: true, expect: '표시할 문의가 없어요.' }, note: '평소 모습입니다.' },
      ],
    },
    {
      id: 'admin-inquiry', title: '문의 읽기', path: '문의 › 읽기',
      about: '글과 답을 받을 이메일을 보고, 운영자의 이메일로 답을 보낸 뒤 표시합니다.',
      rules: [
        { text: '운영 도구에서 답장이 나가지는 않습니다. 이메일 주소를 누르면 쓰는 컴퓨터의 메일 앱이 열립니다.', status: 'done', from: '운영자 2026-12-27의 뜻을 따름' },
        { text: '누가 보냈는지 회원 상세로 이어집니다. 이름과 전화번호는 여전히 보이지 않습니다.', status: 'done', from: `${RULES} 10.2` },
        { text: '답장에 다른 회원의 이름이나 신고가 있었다는 말을 적지 않도록 화면이 먼저 알립니다.', status: 'done', from: `${RULES} 10.2` },
        { text: '답했다는 표시는 한 번만 할 수 있고 누가 언제 했는지 남습니다. 표시하고 {privacy.inquiryRetentionDays}일이 지나면 문의를 지웁니다. 이 기간은 임시 값입니다.', status: 'done', from: '정할 것 30번' },
      ],
      states: [
        { id: 'read', name: '답하기 전', shot: { open: '/inquiries/q1', expect: '본인에게 보인 정지 사유' }, note: '정지된 사람의 문의에는 본인에게 보인 사유가 함께 보입니다.' },
        { id: 'done', name: '답한 뒤', shot: { open: '/inquiries/q4', expect: '이메일로 답함' }, note: '답한 때와 메모가 남습니다.' },
      ],
    },
    {
      id: 'admin-reports', title: '신고 목록', path: '대시보드 › 신고 관리',
      about: '회원이 보낸 신고를 봅니다. 처음에는 처리하지 않은 것만 보입니다.',
      rules: [
        { text: '신고만으로는 대화가 끝나거나 계정이 멈추지 않습니다. 사람이 읽고 정합니다.', status: 'done', from: '사람과의 대화 설계 4' },
        { text: '신고가 들어와도 운영자에게 알림이 가지 않습니다.', status: 'todo', from: '코드 확인' },
      ],
      states: [
        { id: 'pending', name: '처리 전', shot: { open: '/reports', expect: '신고 관리' }, note: '새로 들어온 것이 위에 옵니다.' },
        { id: 'empty', name: '없을 때', shot: { open: '/reports', empty: true, expect: '표시할 신고가 없어요.' }, note: '처리할 신고가 없을 때입니다.' },
      ],
    },
    {
      id: 'admin-report', title: '신고 읽기와 처리', path: '신고 관리 › 상세',
      about: '신고한 사람이 적은 글을 읽고 네 가지 중 하나로 처리합니다.',
      rules: [
        { text: '지금 앱에서 들어온 신고에는 두 사람의 대화가 보이지 않습니다. 신고는 새 대화방에 연결되는데 이 화면은 옛 대화만 찾습니다. 글만 보고 정해야 합니다.', status: 'ask', from: '코드 확인' },
        { text: '경고는 운영자 메모로만 남고 본인에게 알리지 않습니다.', status: 'done', from: '화면 문구' },
        { text: '계정을 정지하면 새 소개에서 빠지고, 이어져 있던 편지와 대화도 닫힙니다. 상대에게 까닭은 보이지 않습니다.', status: 'done', from: '사람과의 대화 설계 5' },
        { text: '신고한 사람에게 처리 결과를 알리는 길이 없습니다.', status: 'todo', from: '코드 확인' },
      ],
      states: [
        { id: 'open', name: '처리하기 전', shot: { open: '/reports/r1', expect: '무근거로 종결' }, note: '무근거로 종결, 확인 후 무조치, 경고 기록, 계정 정지 중에서 고릅니다. 직업군과 자기소개는 옛 칸이라 새 회원에게는 비어 있습니다.' },
        { id: 'suspend', name: '정지를 고르면', shot: { open: '/reports/r1', tap: ['계정 정지'], expect: '고른 문장이 정지된 본인에게 보입니다' }, note: '정지 사유를 고르지 않으면 정지할 수 없습니다. 누가 신고했는지 짐작할 수 있으면 "그 밖"을 고르라고 알립니다.' },
        { id: 'done', name: '처리한 뒤', shot: { open: '/reports/r3', expect: '처리 결과' }, note: '처리한 때와 메모가 남습니다.' },
      ],
    },
    {
      id: 'admin-reviews', title: '인증 검수', path: '대시보드 › 인증 검수',
      about: '사진과 재직 인증을 사람이 승인하는 화면입니다. 지금 흐름에서는 여기에 아무것도 올라오지 않습니다.',
      rules: [
        { text: '사진은 자동 검사에서 걸린 것만 오게 되어 있는데, 그 자동 검사가 아직 없어 모든 사진이 바로 통과합니다.', status: 'todo', from: '코드 확인, BACKLOG 9' },
        { text: '재직은 업체 자료로 확인하기로 해서 사람이 승인할 일이 없습니다. 이 칸에 신청이 들어오는 길도 없습니다.', status: 'todo', from: '결정 2026-11-29 에이픽, 코드 확인' },
        { text: '운영자가 늘 검수하는 구조는 두지 않습니다.', status: 'ask', from: `${RULES} 하드룰 7` },
      ],
      states: [
        { id: 'empty', name: '지금 모습', shot: { open: '/reviews', empty: true, expect: '검수 대기 중인 사진이 없어요.' }, note: '늘 이렇게 비어 있습니다.' },
        { id: 'photo', name: '걸린 사진이 있을 때', shot: { open: '/reviews', expect: '자동 검수 플래그' }, note: '자동 검사를 붙이면 이렇게 보입니다. 사진 자리에는 예시 그림을 넣었습니다.',
          rules: [{ text: '승인을 기다리는 사진도 소개에 쓰입니다. 반려한 사진만 빠집니다.', status: 'done', from: '소개 엔진과 편지 설계 8.5' }] },
      ],
    },
    {
      id: 'admin-users', title: '회원 목록', path: '대시보드 › 사용자 목록',
      about: '회원을 지역, 계정 상태, 인증 여부로 찾습니다.',
      rules: [
        { text: '이름, 휴대폰 번호, 이메일, 카카오·Apple 계정은 보이지 않고 그것으로 찾을 수도 없습니다.', status: 'done', from: `${RULES} 10.2` },
        { text: '문의한 사람은 문의 화면에서 바로 이어집니다.', status: 'done', from: '운영자 2026-12-27의 뜻을 따름' },
      ],
      states: [{ id: 'list', name: '목록', shot: { open: '/users', expect: '전체 4명' }, note: '"대기"는 본인인증은 했지만 기본 프로필을 다 적지 않은 사람입니다.' }],
    },
    {
      id: 'admin-user', title: '회원 상세', path: '사용자 목록 › 상세',
      about: '한 사람의 인증과 신고 이력을 보고 계정을 정지하거나 풀 수 있습니다.',
      rules: [
        { text: '갈피와의 대화, 갈피가 기억하는 것, 소개를 넘긴 이유는 운영자에게도 보이지 않습니다.', status: 'done', from: `${RULES} 하드룰 2, 코드 확인` },
        { text: '프로필, 완성도, 관계 성향, 매너·싱글 서약은 옛 가입 때의 칸입니다. 지금 가입한 사람은 모두 비어 있거나 "미완료"로 보여 문제가 있는 회원처럼 읽힐 수 있습니다.', status: 'fix', from: '코드 확인, BACKLOG 3·12' },
        { text: '정지와 해제는 누가 언제 했는지 기록이 남습니다.', status: 'done', from: '코드 확인' },
        { text: '정지할 때 사유를 다섯 갈래 가운데 하나로 꼭 고릅니다. 고른 문장이 정지된 본인의 문의 화면에 보입니다. 신고가 있었는지와 누가 신고했는지는 알리지 않습니다.', status: 'done', from: '운영자 2026-12-27' },
        { text: '정지된 채 탈퇴한 사람의 재가입 막기는 운영 도구에서 풀 수 없습니다. 잘못 정지했을 때 되돌릴 길이 필요합니다.', status: 'todo', when: '출시 전', from: '코드 확인' },
      ],
      states: [
        { id: 'active', name: '활성 회원', shot: { open: '/users/ex-02', expect: '계정 상태 변경' }, note: '프로필을 다 적고 가입을 마친 사람도 지금은 이렇게 보입니다.' },
        { id: 'suspended', name: '정지된 회원', shot: { open: '/users/ex-03', expect: '정지 해제' }, note: '본인에게 보인 정지 사유가 있고, 정지 해제를 고를 수 있습니다.' },
      ],
    },
  ],
  policy: [
    { title: '사람이 보는 일과 자동으로 정하는 일', rules: [
      { text: '누구를 소개할지는 갈피가 정합니다. 운영자가 고르거나 바꾸는 화면은 없습니다.', status: 'done', from: `${RULES} 하드룰 7` },
      { text: '답 없이 지나간 일이 거듭되어 편지가 줄어드는 것은 자동입니다.', status: 'done', from: `${WAIT} 4` },
      { text: '노쇼로 소개를 멈추기 전에는 본인에게 알리고, 사정을 보내면 사람이 읽습니다.', status: 'done', from: `${V2} 4.4` },
      { text: '계정 정지는 사람만 합니다. 자동으로 정지되는 일은 없습니다.', status: 'done', from: '코드 확인' },
      { text: '갈피의 소개 결정에 설명을 요청하거나 거부하면 사람이 답해야 합니다. 따로 받는 메뉴는 없고 서비스 이용 문의로 옵니다. 답할 때는 일반 기준만 알리고 상대에 관한 것은 말하지 않습니다.', status: 'done', from: `운영자 2026-12-27, ${RULES} 10.2d` },
      { text: '자동으로 정하는 기준과 절차를 처리방침에 공개합니다.', status: 'todo', when: '출시 전', from: `${RULES} 10.2d` },
    ] },
    { title: '운영자가 볼 수 있는 것과 없는 것', rules: [
      { text: '볼 수 있는 것은 나이, 성별, 지역, 계정 상태, 인증 여부, 신고 내용, 본인이 보낸 만남 사정과 문의, 답을 받을 이메일입니다.', status: 'done', from: '코드 확인' },
      { text: '볼 수 없는 것은 이름, 연락처, 갈피와의 대화, 갈피의 기억, 넘긴 이유, 노쇼를 알린 사람입니다.', status: 'done', from: `${RULES} 10.2, ${WAIT} 5.2` },
      { text: '운영자가 쓴 메모와 신고 내용은 어떤 회원에게도 보이지 않습니다.', status: 'done', from: `${RULES} 10.2` },
      { text: '결정과 정지는 모두 기록됩니다. 무엇을 열어 봤는지는 기록하지 않습니다.', status: 'done', from: '코드 확인' },
    ] },
  ],
  asks: [
    { no: 4, first: true, q: '신고가 들어오면 운영자가 두 사람의 대화를 어디까지 볼까요?', screen: 'admin-report', on: ['report'], state: 'open',
      now: '지금은 신고한 사람이 적은 글만 보이고 대화는 전혀 보이지 않습니다. 만들려던 것은 대화를 보여 주는 화면이었습니다.',
      options: ['신고된 대화방만 전체 보기', '신고하기 직전 30개만 보기', '신고한 사람이 적은 글만 보기'],
      pick: '신고하기 직전 30개만 보기. 한쪽 말만 듣고 정지하는 일을 막으면서, 두 사람의 대화를 필요한 만큼만 엽니다. 신고 화면과 처리방침에도 "신고하면 최근 대화를 운영자가 읽는다"고 적습니다.', from: '사람과의 대화 설계 5, 코드 확인' },
    { no: 5, first: true, q: '자동 검사에서 걸린 사진은 누가 볼까요?', screen: 'admin-reviews', on: ['write-profile'], state: 'photo',
      now: '자동 검사가 없어 어떤 사진이든 편지에 실릴 수 있습니다. 화면은 사람이 하나씩 승인하는 옛 방식으로 만들어져 있습니다.',
      options: ['자동으로 막고 다른 사진을 부탁하기, 이의가 있을 때만 사람이 보기', '걸린 사진을 모두 사람이 보기'],
      pick: '자동으로 막고 이의가 있을 때만 사람이 보기. 운영자가 늘 검수하지 않는다는 원칙과 맞고, 사람이 볼 때까지 부적절한 사진이 쓰이는 틈도 없습니다.', from: `${RULES} 하드룰 7, 코드 확인` },
  ],
};
