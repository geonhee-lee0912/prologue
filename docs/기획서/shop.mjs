/**
 * 상점·설정·안전 — 화면·상태·규칙·정할 것. 쓰는 법은 letters.mjs 머리글과 같다. 금액은 적지 않는다.
 */
import { after, scenario } from '../../scripts/spec/shot.mjs';

const V2 = '컨셉 v2';
const MONEY = '결정 2026-11-08';
const ROOM = '사람과의 대화 설계';
const ENGINE = '소개 엔진과 편지 설계';
const RULES = 'AGENTS.md';
const CODE = '코드 확인';

const at = (key, go, extra) => ({ setup: after(scenario(key)), go, ...extra });
/** 연결된 상대가 있는 예시 계정에서 그 대화방의 번호로 연다 */
const room = (path, extra) => ({ setup: after(scenario('connected'), `() => window.app.go(${JSON.stringify(path)}.replace('ROOM', window.app.get().connections[0].id))`), ...extra });
const member = () => { const { app } = window; app.set({ galpiChatAccess: 'member', trialEndsAt: null, shopLedger: { order: null, membership: { startedAt: new Date(Date.now() - 6 * 86400000).toISOString(), months: 1, period: 0, renews: false } } }); };
/** 정지된 계정으로 로그인하려다 거절당한 것처럼 — 서버 대신 예시 확인표를 준다 */
const refused = () => {
  window.app.find('lib/inquiry.ts').holdInquiryPass({ kind: 'account', reason: 'profile', pass: 'example' });
  window.app.find('lib/api.ts').api.sendSignedOutInquiry = async () => undefined;
};
const late = () => {
  const { api, ApiError } = window.app.find('lib/api.ts');
  api.sendSignedOutInquiry = async () => { throw new ApiError('UNAUTHORIZED', '', 401); };
};
/** 문의 화면이 열리면 글과 이메일을 채운다 */
const written = () => {
  const timer = setInterval(() => {
    const [body, email] = ['문의 내용', '답을 받을 이메일'].map(label => document.querySelector(`[aria-label="${label}"]`));
    if (!body || !email) return;
    clearInterval(timer);
    for (const [el, value] of [[body, '프로필 사진은 제가 맞아요. 다시 확인해 주세요.'], [email, 'name@example.com']]) {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, value);
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  }, 100);
};

export default {
  lead: '돈을 받는 것, 계정을 관리하는 것, 위험에서 지키는 것을 모았습니다. 결제는 아직 붙지 않았고 상점은 모두 예시로만 움직입니다.',
  flow: ['무료로 시작', '7일 체험', '구독 또는 연결권', '연결'],
  screens: [
    {
      id: 'shop', title: '상점', path: '홈 › 상점',
      about: '파는 것은 멤버십과 연결권입니다. 내 연결권이 몇 장인지 맨 위에 보입니다.',
      rules: [
        { text: '멤버십은 1개월과 3개월, 연결권은 한 장씩 팝니다. 앱 안에서 쓰는 돈이나 포인트는 두지 않습니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 5.3` },
        { text: '출시 앱에서는 구매 버튼이 "판매 준비 중"으로 막혀 있습니다.', status: 'done', from: CODE },
        { text: '남녀 모두 같은 상품을 같은 값에 삽니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 5.1` },
      ],
      states: [
        { id: 'list', name: '상품', shot: at('waiting', '/shop', { fixed: true, expect: '사용 가능' }), note: '누르면 상품마다 설명 화면이 열립니다. 금액은 그 안에 있습니다.' },
        { id: 'member', name: '구독 중', shot: { setup: after(scenario('waiting'), member), go: '/shop', fixed: true, expect: '이용 중' }, note: '멤버십 칸에 "이용 중"이라고만 표시합니다.' },
      ],
    },
    {
      id: 'membership', title: '멤버십', path: '상점 › 멤버십',
      about: '무료와 구독의 차이를 표로 보여 주고, 기다리는 사람을 지키는 약속을 결제 전에 알립니다.',
      rules: [
        { text: '구독은 저절로 이어지지 않습니다. 원하는 사람만 자동 갱신을 켭니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 5.5` },
        { text: '환불 규칙과 계산하는 법을 결제하기 전에 보여 줍니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 5.7` },
        { text: '금액 자리는 "스토어 가격"으로 비어 있습니다.', status: 'todo', when: '금액을 정하고 스토어에 상품을 올린 뒤', from: 'BACKLOG 12' },
        { text: '자동 갱신하는 사람에게는 3일 전과 하루 전에 갈피가 알립니다.', status: 'todo', when: '결제 작업 때', from: `${V2} 5.5` },
      ],
      states: [
        { id: 'free', name: '무료일 때', shot: at('waiting', '/shop/membership', { expect: '이용 혜택' }),
          note: '체험을 쓰지 않았으면 체험 버튼이 가장 크게 보입니다.',
          rules: [
            { text: '체험은 {trial.days}일이고 연결권 {trial.tickets}장을 줍니다. 한 사람에 한 번이고, 끝나도 결제되지 않습니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 5.4` },
            { text: '구매는 막혀 있지만 체험 버튼은 출시 앱에서도 눌립니다. 누르면 그 휴대폰에서만 체험이 시작되고 서버는 모릅니다. 막아야 합니다.', status: 'fix', on: ['galpi-chat'], from: CODE },
          ] },
        { id: 'trial', name: '체험 중', shot: { setup: after(scenario('waiting'), () => { window.app.get().startTrial(); }), go: '/shop/membership', expect: '무료 체험 중' }, note: '언제까지인지 보여 줍니다.' },
        { id: 'confirm', name: '구매 확인', shot: { setup: after(scenario('trialEnded')), go: '/shop/membership', fixed: true, tap: ['모의 구매하기'], expect: '환불 규칙' },
          note: '사진은 검토용 모의 구매입니다. 실제로는 이다음에 스토어 결제창이 뜹니다.' },
        { id: 'member', name: '구독 중', shot: { setup: after(scenario('waiting'), member), go: '/shop/membership', expect: '이번 이용 기간은' }, note: '끝나는 날과 자동 갱신 여부를 보여 줍니다.' },
        { id: 'pending', name: '결제 확인 중', shot: { open: '/shop/membership?preview=shop-pending', expect: '결제를 확인하고 있어요' }, note: '확인이 끝날 때까지 새로 결제하지 못하게 막습니다.' },
        { id: 'grace', name: '갱신 결제가 안 됐을 때', shot: { open: '/shop/membership?preview=shop-grace', expect: '갱신 결제가 아직 안 됐어요' }, note: '스토어가 정한 기간 동안은 구독이 이어집니다.' },
        { id: 'gathering', name: '소개가 열리기 전', shot: at('gathering', '/shop/membership', { expect: '소개가 열리기 전에는 모든 기능이 무료예요' }),
          note: '모이는 동안에는 팔지 않고 체험도 시작하지 않습니다.',
          rules: [{ text: '모이는 동안에는 모든 기능이 무료입니다.', status: 'demo', from: CODE }] },
      ],
    },
    {
      id: 'connection-ticket', title: '연결권', path: '상점 › 연결권',
      about: '구독하지 않은 사람이 소개받은 상대와 대화를 시작할 때 한 장을 씁니다.',
      rules: [
        { text: '수락할 때 한 장을 맡아 두고, 대화가 실제로 시작되면 씁니다. 상대가 넘기거나 답하지 않으면 돌아옵니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 5.3` },
        { text: '산 연결권은 만료되지 않습니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 5.3` },
        { text: '지금 서버에서는 연결권 없이도 연결됩니다.', status: 'todo', when: '결제 작업 때', from: 'BACKLOG 13' },
      ],
      states: [{ id: 'detail', name: '상품 설명', shot: at('waiting', '/shop/connection-ticket', { fixed: true, expect: '언제 쓰나요?' }), note: '돌아오는 경우를 사기 전에 알립니다.' }],
    },
    {
      id: 'wallet', title: '내 연결권', path: '설정 › 내 연결권',
      about: '지금 쓸 수 있는 연결권과 맡겨 둔 것, 쓴 것을 나눠 보여 줍니다.',
      rules: [{ text: '상태는 다섯 가지입니다. 사용 가능, 돌려받음, 예약 중, 사용 완료, 처리 확인 중.', status: 'demo', when: '결제 작업 때', from: MONEY }],
      states: [
        { id: 'some', name: '있을 때', shot: at('waiting', '/shop/wallet', { fixed: true, expect: '지금 쓸 수 있어요' }), note: '체험으로 받은 것과 산 것을 구분해 적습니다.' },
        { id: 'empty', name: '없을 때', shot: { setup: after(scenario('waiting'), () => window.app.set({ tickets: [] })), go: '/shop/wallet', fixed: true, expect: '아직 연결권이 없어요' }, note: '사라고 재촉하지 않고 어떤 연결권이 모이는지만 알립니다.' },
      ],
    },
    {
      id: 'purchase-recovery', title: '구매 복구', path: '검토용 화면',
      about: '결제한 뒤 앱이 꺼져도 연결권을 잃지 않는지 미리 보는 화면입니다. 출시 앱에서는 안내 한 줄만 보입니다.',
      rules: [{ text: '같은 결제를 여러 번 확인해도 연결권은 한 번만 줍니다.', status: 'demo', when: '결제 작업 때', from: MONEY }],
      states: [
        { id: 'start', name: '시작', shot: { open: '/shop/recovery?preview=isolated-billing-recovery', fixed: true, expect: '모의 구매 시작' }, note: '사용자가 들어오는 길은 없습니다.' },
        { id: 'waiting', name: '결과 대기', shot: { open: '/shop/recovery?preview=isolated-billing-recovery', fixed: true, tap: ['모의 구매 시작'], expect: '구매 결과를 기다리고 있어요' }, note: '답이 오기 전에는 새 주문을 만들지 않습니다.' },
      ],
    },
    {
      id: 'my-settings', title: '설정', path: '홈 › 설정',
      about: '소개, 이용권, 알림과 안전, 도움과 계정을 한곳에 모았습니다.',
      rules: [
        { text: '로그아웃하면 이 기기에 남은 내 정보를 비웁니다. 다시 로그인하면 소개와 대화가 그대로 있습니다.', status: 'done', from: 'BACKLOG 12' },
        { text: '로그아웃하면 서버가 알림 받을 기기도 지웁니다.', status: 'done', from: CODE },
        { text: '민감정보 동의를 거두는 자리가 없습니다.', status: 'fix', on: ['consent-document'], from: 'BACKLOG 8' },
      ],
      states: [
        { id: 'default', name: '처음 모습', shot: at('waiting', '/settings', { expect: '회원 탈퇴' }), note: '맨 아래 "미리보기 시나리오"는 검토용이라 출시 앱에는 없습니다.' },
        { id: 'logout', name: '로그아웃 확인', shot: at('waiting', '/settings', { tap: ['로그아웃'], expect: '이 기기에서 로그아웃할까요?' }), note: '확인창으로 한 번 더 묻습니다.' },
      ],
    },
    {
      id: 'help', title: '고객센터', path: '설정 › 고객센터·약관',
      about: '자주 묻는 질문, 문의, 약관이 있습니다.',
      rules: [
        { text: '연결권 만료일을 알려 주는 답이 두 군데 남아 있습니다. 연결권은 만료되지 않기로 했으니 고쳐야 합니다.', status: 'fix', on: ['wallet'], from: `${V2} 5.3, ${CODE}` },
        { text: '개인정보 처리방침은 자리만 있고 본문이 없습니다.', status: 'todo', when: '출시 전 법률 확인과 함께', from: 'BACKLOG 12' },
      ],
      states: [
        { id: 'faq', name: '처음 모습', shot: at('waiting', '/my/help', { expect: '자주 묻는 질문' }), note: '질문을 누르면 그 자리에서 답이 펼쳐집니다.' },
        { id: 'expiry', name: '고칠 답', shot: at('waiting', '/my/help', { tap: ['연결권 만료일을 알고 싶어요'], expect: '원래 만료일이 적용돼요' }), note: '상점에서는 만료되지 않는다고 하고, 내 연결권 화면에도 만료일이 없습니다.' },
        { id: 'policy', name: '개인정보 처리방침', shot: at('waiting', '/my/privacy-policy', { fixed: true, expect: '전문은 출시 전에' }), note: '로그인하지 않아도 볼 수 있습니다.' },
      ],
    },
    {
      id: 'inquiry', title: '서비스 이용 문의', path: '고객센터 › 서비스 이용 문의',
      about: '서비스 이용 문의와, 정지돼 로그인하지 못한 사람의 문의 두 가지만 받습니다. 운영자가 읽고 이메일로 답합니다.',
      rules: [
        { text: '보낸 글은 운영 도구의 "문의"에 모입니다. 답은 적어 준 이메일로 사람이 보냅니다.', status: 'done', from: '운영자 2026-12-27' },
        { text: '"소개 결정에 대한 설명 요청" 메뉴는 두지 않습니다. 답하다 보면 상대가 갈피에게만 한 말이나 넘긴 이유가 새어 나갈 수 있어서입니다. 법에서 정한 요청이 오면 서비스 이용 문의로 받고, 갈피가 소개를 정하는 일반 기준만 답합니다.', status: 'done', from: `운영자 2026-12-27, ${RULES} 10.2d` },
        { text: '설명 요청을 이렇게 받아도 되는지 처리방침을 확인받을 때 변호사에게 함께 묻습니다.', status: 'todo', when: '출시 전 법률 확인과 함께', from: `${RULES} 10.2d` },
        { text: '가입·로그인 문의는 받지 않습니다. 운영 도구에 로그인 계정을 바꿔 주는 기능이 없고, 이메일만 보고 바꿔 주면 남의 계정을 빼앗는 데 쓰일 수 있습니다. 가입한 계정을 잃은 사람은 앱스토어의 고객지원 연락처로 받습니다.', status: 'done', from: '운영자 2026-12-27' },
        { text: '정지돼 로그인하지 못한 사람도 보낼 수 있습니다. 로그인을 거절하면서 {inquiry.passMinutes}분 동안 쓸 수 있는 확인표를 주어 누구의 문의인지 이어집니다. 시간이 지나면 다시 로그인해 보라고 알립니다.', status: 'done', from: '운영자 2026-12-27의 뜻을 따름' },
        { text: '글은 {inquiry.maxChars}자까지, 한 사람이 하루에 {inquiry.maxPerDay}번까지 보냅니다. 보내지 못하면 쓴 글을 지우지 않고 이유를 알립니다.', status: 'done', from: '운영자 2026-12-27의 뜻을 따름' },
        { text: '건강 같은 민감한 말과 연락처는 가려서 저장합니다. 이메일은 답할 때만 쓰고, 답한 지 {privacy.inquiryRetentionDays}일이 지나면 문의를 통째로 지웁니다. 이 기간은 임시 값입니다.', status: 'done', from: `${RULES} 10.2b, 정할 것 30번` },
        { text: '이메일을 받는다는 것과 보관 기간을 개인정보 처리방침에 적어야 합니다.', status: 'todo', when: '출시 전 법률 확인과 함께', from: 'BACKLOG 8' },
        { text: '설명할 수 있게 소개마다 갈피가 근거로 삼은 기억을 남겨 둡니다.', status: 'done', from: `${ENGINE} 4` },
      ],
      states: [
        { id: 'write', name: '문의 쓰기', shot: at('waiting', '/my/inquiry', { fixed: true, expect: '무엇을 도와드릴까요?' }), note: '연락처나 상대방 정보는 적지 말라고 알립니다.' },
        { id: 'account', name: '계정 정지 문의', shot: at('waiting', '/my/inquiry?kind=account', { setup: after(scenario('waiting'), refused), fixed: true, expect: '정지 사유' }), note: '정지된 사람이 로그인하려 할 때 뜨는 알림창에서 "문의하기"를 누르면 열립니다.',
          rules: [
            { text: '정지 사유는 다섯 갈래 가운데 하나로만 알립니다. 대화, 프로필, 싱글 여부, 금전·광고, 그 밖입니다. 운영자가 정지할 때 고릅니다.', status: 'done', from: '운영자 2026-12-27' },
            { text: '신고가 있었는지, 누가 언제 무슨 말을 했는지는 알리지 않습니다.', status: 'done', from: `${RULES} 10.2` },
            { text: '정지된 채 탈퇴한 사람은 사유를 남기지 않아, 다시 가입하려 할 때 "이용 약속을 지키지 않았어요."만 보입니다.', status: 'done', from: '조사 2026-12-25 재가입' },
          ] },
        { id: 'expired', name: '보내지 못했을 때', shot: at('waiting', '/my/inquiry?kind=account', { setup: after(scenario('waiting'), refused, late, written), fixed: true, tap: ['보내기'], expect: '시간이 지났어요' }), note: '쓴 글이 그대로 남아 있습니다. 하루 수를 넘었거나 연결이 끊긴 때에도 버튼 위에 이유가 보입니다.' },
        { id: 'sent', name: '보낸 뒤', shot: at('waiting', '/my/inquiry?kind=account', { setup: after(scenario('waiting'), refused, written), fixed: true, tap: ['보내기'], expect: '문의를 보냈어요' }), note: '"확인"을 누르면 온 곳으로 돌아갑니다.' },
      ],
    },
    {
      id: 'safety', title: '차단', path: '대화방·편지 › 차단·신고',
      about: '상대를 차단하거나 신고로 넘어가는 자리입니다. 설정에서도 들어갈 수 있습니다.',
      rules: [
        { text: '차단하면 서로의 프로필과 대화가 닫히고 약속이 취소됩니다. 다시 소개되지 않습니다.', status: 'done', from: `${ROOM} 4` },
        { text: '상대에게 차단했다고 알리지 않습니다.', status: 'done', from: `${RULES} 10.2` },
        { text: '차단한 상대 목록은 서버에서 받아 오지 않습니다. 로그인한 계정에서는 시간이 지나면 목록이 비어 보일 수 있습니다. 차단은 그대로 이어집니다.', status: 'todo', from: CODE },
        { text: '차단을 푸는 자리가 없습니다.', status: 'ask', from: CODE },
      ],
      states: [
        { id: 'person', name: '차단하기', shot: room('/my/safety?roomId=ROOM', { fixed: true, expect: '이 상대 차단하기' }), note: '무엇이 닫히는지 먼저 알려 줍니다. 버튼을 누르면 확인창으로 한 번 더 묻습니다.' },
        { id: 'blocked', name: '차단한 뒤', shot: room('/my/safety?roomId=ROOM', { fixed: true, tap: ['이 상대 차단하기', '차단하기'], expect: '차단한 상대예요' }), note: '차단한 뒤에도 신고할 수 있습니다.' },
        { id: 'sealed', name: '공개 전 편지에서', shot: { setup: after(scenario('letterOne'), () => { const { app } = window; app.set({ letters: app.get().letters.map(l => ({ ...l, profiles: {} })) }); }), go: '/my/safety?letterId=L-one', fixed: true, expect: '상대를 찾을 수 없어요' },
          note: '로그인한 계정에서 두 사람이 프로필 공개에 동의하기 전의 모습입니다. 서버가 이름을 보내지 않아 차단과 신고 버튼이 모두 사라집니다.',
          },
        { id: 'list', name: '차단·신고 관리', shot: { setup: after(scenario('connected'), () => { const { app } = window; app.get().blockIntroduction({ roomId: app.get().connections[0].id }); }), go: '/my/safety', fixed: true, expect: '차단됨' }, note: '내가 차단한 사람과 신고한 날짜만 보입니다. 신고한 내용은 다시 보여 주지 않습니다.' },
      ],
    },
    {
      id: 'report', title: '신고', path: '차단·신고 › 신고하기',
      about: '까닭을 하나 고르고, 원하면 설명을 적습니다.',
      rules: [
        { text: '대화방에서 한 신고는 서버에 남고 운영 도구에서 읽습니다.', status: 'done', from: `${ROOM} 4` },
        { text: '편지에서 한 신고는 로그인한 계정에서도 전송되지 않습니다. 화면에는 예시라고 적힙니다. 고쳐야 합니다.', status: 'fix', on: ['letter'], from: CODE },
        { text: '운영 도구에서 신고된 대화방의 메시지를 볼 수 없습니다. 고른 까닭과 설명만 보입니다.', status: 'ask', from: CODE },
        { text: '신고해도 대화가 저절로 끝나지 않습니다. 끝내기나 차단은 따로 고릅니다.', status: 'done', from: `${ROOM} 4` },
        { text: '누가 신고했는지 상대에게 알리지 않습니다.', status: 'done', from: `${RULES} 10.2` },
        { text: '거짓으로 미혼이라고 한 사람을 신고하는 까닭이 따로 없습니다. 지금은 "교제 중인 것으로 보임"이나 "허위 정보"를 골라야 합니다.', status: 'todo', from: 'BACKLOG 12' },
      ],
      states: [
        { id: 'write', name: '까닭 고르기', shot: room('/report?previewRoom=ROOM', { expect: '신고 사유' }), note: '예시 계정이라 버튼이 "완료 화면 미리보기"입니다. 로그인한 계정의 대화방에서는 "신고 접수"입니다.' },
        { id: 'done', name: '접수한 뒤', shot: room('/report?previewRoom=ROOM', { fixed: true, tap: ['기타', '완료 화면 미리보기'], expect: '신고 완료 화면 예시예요' }), note: '로그인한 계정의 대화방에서는 "신고가 접수됐어요"와 함께 운영팀이 검토한다고 알립니다.' },
        { id: 'news', name: '소식 글 신고', shot: at('waiting', '/report?question=weekend-together&answer=market', { expect: '신고할 답변' }), note: '신고하는 글을 위에 다시 보여 줍니다.' },
      ],
    },
    {
      id: 'withdraw', title: '회원 탈퇴', path: '설정 › 회원 탈퇴',
      about: '쓰고 있는 것을 먼저 보여 주고, 한 번 더 확인한 뒤 탈퇴합니다.',
      rules: [
        { text: '탈퇴하면 곧바로 소개에서 빠지고, 상대의 대화방도 닫힙니다.', status: 'done', from: `${ENGINE} 5` },
        { text: '프로필, 사진, 갈피와의 대화를 실제로 지우는 일은 아직 없습니다. 지금은 탈퇴했다는 표시만 남깁니다.', status: 'todo', when: '출시 전', from: 'BACKLOG 9·10' },
        { text: '탈퇴한 사람은 같은 계정과 번호로 바로 다시 가입할 수 있습니다. 새 계정이라 프로필과 대화는 이어지지 않습니다.', status: 'done', from: '운영자 2026-12-25' },
        { text: '이용이 정지된 사람은 탈퇴해도 {privacy.rejoinBlockYears}년 동안 다시 가입할 수 없습니다. 탈퇴한 뒤에 신고가 정지로 끝나도 같습니다. 본인인증 식별값을 알아볼 수 없게 바꾼 것과 날짜만 따로 남기고, 기간이 지나면 저절로 지웁니다.', status: 'done', from: '운영자 2026-12-25' },
        { text: '받은 신고가 처리되기 전에 탈퇴한 사람은 결론이 날 때까지 다시 가입할 수 없습니다. 문제가 없다고 끝나면 바로 가입할 수 있습니다.', status: 'done', from: '운영자 2026-12-25' },
        { text: '다시 가입해도 차단과 노쇼 기록은 이어집니다. 신고한 사이는 차단한 것으로 이어서 다시 소개하지 않습니다.', status: 'done', from: '운영자 2026-12-25' },
        { text: '무료 체험을 쓴 사실도 이어 둡니다. 예전 계정과 이어 두는 자리는 만들었고, 무료 체험은 결제를 만들 때 붙입니다.', status: 'todo', when: '결제 작업 때', from: '운영자 2026-12-25' },
        { text: '재가입을 막는 {privacy.rejoinBlockYears}년을 처리방침과 가입 동의에 적고 변호사에게 확인받습니다.', status: 'todo', when: '처리방침 본문과 함께', from: '재가입 제한 기간 조사 2026-12-25' },
        { text: '앱을 켜 둔 채 15분이 지나 탈퇴를 누르면 다시 로그인하라고 합니다. 첫 화면은 고쳤고 여기는 남았습니다.', status: 'fix', when: '출시 전', from: CODE },
        { text: '구독은 스토어에서 따로 끊어야 합니다. 구독 중인 사람에게만 알립니다.', status: 'demo', when: '결제 작업 때', from: CODE },
        { text: '탈퇴해도 알림 받을 휴대폰 기록이 지워지지 않습니다. 로그아웃할 때는 지웁니다.', status: 'fix', when: '알림을 잇기 전', from: CODE },
      ],
      states: [
        { id: 'review', name: '떠나기 전', shot: at('connected', '/my/j07-withdraw', { fixed: true, expect: '떠나기 전에 확인해 주세요' }), note: '남은 연결권과 약속을 보여 줍니다. 붙잡는 말은 하지 않습니다.' },
        { id: 'confirm', name: '마지막 확인', shot: at('connected', '/my/j07-withdraw', { fixed: true, tap: ['탈퇴 계속하기'], expect: '정말 탈퇴할까요?' }), note: '무엇이 사라지고 무엇이 남는지 적습니다.' },
      ],
    },
  ],
  policy: [
    { title: '무료와 구독', rules: [
      { text: '무료 사용자도 소개를 받습니다. 연결할 때만 연결권이 필요합니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 5.1` },
      { text: '구독하면 갈피와 자유롭게 대화하고, 연결권 없이 연결하고, 한 주에 받을 수 있는 편지가 늘어납니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 5.1` },
      { text: '돈으로 더 매력적인 사람을 살 수 없습니다. 같은 사람을 누구에게 먼저 소개할지도 돈으로 정하지 않습니다.', status: 'done', from: `${V2} 5.1` },
      { text: '넘겨지거나 답을 못 받은 뒤 {membership.hardMomentRestDays}일은 구독을 권하지 않습니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 5.2` },
      { text: '조건 인증은 구독에 들어 있고, 무료 사용자는 인증에 드는 비용만 냅니다.', status: 'demo', when: '인증 업체를 정한 뒤', from: `${V2} 5.6` },
    ] },
    { title: '연결권과 환불', rules: [
      { text: '서로 수락하고, 첫 메시지에 상대가 {credit.firstReplyHours}시간 안에 답하면 연결권을 씁니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 3.4` },
      { text: '대화가 시작되기 전에 내가 먼저 끝내면 내 연결권은 쓴 것이 되고, 상대의 연결권은 돌아갑니다.', status: 'demo', when: '결제 작업 때', from: MONEY },
      { text: '차단이나 신고로 끝났으면 바로 정하지 않고 확인합니다.', status: 'demo', when: '결제 작업 때', from: MONEY },
      { text: '산 지 7일 안에는 쓰지 않은 연결권을 모두 돌려줍니다. 구독은 쓴 날만 빼고 돌려줍니다.', status: 'todo', when: '결제 작업 때', from: `${V2} 5.7` },
      { text: '7일이 지나면 쓰고 있는 달은 돌려주지 않습니다. 3개월 구독은 시작하지 않은 달을 돌려줍니다.', status: 'todo', when: '결제 작업 때', from: `${V2} 5.7` },
      { text: '서비스 장애나 우리 잘못이면 쓰고 있는 달도 남은 날만큼 돌려줍니다.', status: 'todo', when: '결제 작업 때', from: `${V2} 5.7` },
      { text: '앱에서 환불을 신청하는 길이 없습니다. 아이폰은 환불을 애플이 정합니다.', status: 'todo', when: '결제 작업 때', from: 'BACKLOG 12' },
    ] },
    { title: '신고와 차단', rules: [
      { text: '신고는 사람이 읽고 처리합니다. 필요하면 계정을 멈춥니다.', status: 'done', from: CODE },
      { text: '계정이 멈추면 진행 중인 편지와 대화가 닫힙니다.', status: 'done', from: `${ENGINE} 5` },
      { text: '신고한 내용은 상대에게도, 신고한 본인에게도 다시 보이지 않습니다.', status: 'done', from: `${RULES} 10.2` },
      { text: '차단하거나 신고한 상대에게 답하지 않은 것은 "답 없이 지나간 연결"로 세지 않습니다.', status: 'done', from: '무시·노쇼·기다림 설계 3' },
      { text: '신고된 대화를 얼마 동안 보관할지 정해지지 않았습니다.', status: 'todo', when: '법률 확인과 함께', from: 'BACKLOG 13' },
    ] },
    { title: '개인정보와 탈퇴', rules: [
      { text: '휴대폰 번호는 알아볼 수 없게 바꿔서만 저장합니다. 본인인증에서 받은 이름은 저장하지 않습니다. 생년월일은 만 나이를 세는 데만 쓰고 나이 숫자만 보이며, 탈퇴하면 지웁니다.', status: 'done', from: `${RULES} 10.1, 운영자 2027-01-02` },
      { text: '약속 장소와 만남 답은 탈퇴하고 {privacy.meetingRecordRetentionDays}일 뒤 지웁니다. 처리 중인 신고가 있으면 끝날 때까지 둡니다. 날짜는 법률 확인 전의 임시 값입니다.', status: 'done', from: '무시·노쇼·기다림 설계 8' },
      { text: '갈피의 답을 만들려고 대화를 미국의 AI 회사에 맡깁니다. 처리방침에 적기로 했습니다.', status: 'todo', when: '처리방침 본문과 함께', from: `${RULES} 10.2c (운영자 12-06)` },
      { text: 'AI가 소개를 정하는 기준과 절차도 처리방침에 공개합니다.', status: 'todo', when: '처리방침 본문과 함께', from: `${RULES} 10.2d` },
    ] },
    { title: '알림', rules: [
      { text: '앱이 알림 받을 기기를 등록하지 않아 지금은 어떤 알림도 휴대폰에 가지 않습니다. 서버는 보낼 준비가 되어 있습니다.', status: 'todo', when: '출시 전', from: CODE },
      { text: '사람이 보낸 메시지 알림에는 이름과 내용을 넣지 않습니다.', status: 'todo', when: '기기 등록과 함께', from: `${ROOM} 4` },
      { text: '알림을 누르면 그 대화방이나 편지로 바로 갑니다.', status: 'todo', when: '기기 등록과 함께', from: 'BACKLOG 13' },
      { text: '답장을 재촉하는 알림은 보내지 않습니다.', status: 'done', from: `${RULES} 하드룰 6` },
    ] },
  ],
  asks: [
    { no: 19, q: '신고한 사람에게 결과를 알려 줄까요?', screen: 'report', on: ['admin-report'], state: 'done',
      now: '접수됐다고만 알리고 그다음은 알리지 않습니다.',
      options: ['확인을 마쳤다는 사실만 알리기', '알리지 않기'],
      pick: '확인을 마쳤다는 사실만 알리기. 신고가 읽혔다는 것을 알면 안심할 수 있고, 상대가 어떤 조치를 받았는지는 드러나지 않습니다.', from: '신고·차단·제재 정책 10.3' },
    { no: 20, q: '차단을 풀 수 있게 할까요?', screen: 'safety', on: ['room'], state: 'list',
      now: '한 번 차단하면 풀 수 없습니다. 차단하기 전에 풀 수 없다고 알려 주지도 않습니다.',
      options: ['풀지 못하게 두고 차단 전에 알리기', '설정에서 풀 수 있게 하기'],
      pick: '풀지 못하게 두고 차단 전에 알리기. 풀어도 다시 소개되지 않아서 얻는 것이 적고, 끝난 관계가 다시 열리지 않는 편이 안전합니다.', from: '신고·차단·제재 정책 7.4' },
    { no: 28, first: true, q: '구독과 연결권의 가격을 얼마로 할까요?', screen: 'membership', state: 'confirm', on: ['shop', 'connection-ticket', 'conditions'],
      now: '앱에는 금액 자리가 비어 있습니다. 정할 것은 1개월, 3개월, 연결권 한 장, 조건 인증 실비입니다. 가격 자료는 회사 저장소의 결정 카드에 있어 여기서는 볼 수 없습니다. 이미 정하셨다면 정했다고만 알려 주세요.',
      options: ['회사 저장소의 결정 카드대로 확정', '실제 AI 비용을 잰 뒤 다시 보기'],
      pick: '실제 AI 비용을 잰 뒤 확정. 구독료가 갈피 대화 비용을 덮는지 먼저 봐야 합니다. 금액은 공개되는 이 저장소에 적지 않습니다.', from: '컨셉 v2 머리글, BACKLOG 12' },
    { no: 30, first: true, q: '신고된 대화와 탈퇴한 사람의 기록을 얼마 동안 보관할까요?', screen: 'withdraw', state: 'review', on: ['report', 'admin-report', 'admin-appeal'],
      now: '끝난 대화와 신고된 대화의 보관 기간이 없습니다. 만남 기록과 사정 글, 답한 문의는 180일 뒤 지우는데 임시 값입니다. 탈퇴한 사람이 다녀온 장소 기록과, 다시 가입했을 때 차단과 노쇼를 이어 줄 본인인증 식별값을 언제 지울지도 정하지 않았습니다.',
      options: ['모두 180일로 맞추고 변호사에게 확인받기', '종류마다 다르게 정하기'],
      pick: '180일로 맞추고 확인받기. 사용자에게 설명하기 쉽고, 노쇼를 세는 기간과도 같습니다. 처리되지 않은 신고가 있으면 끝날 때까지 둡니다.', from: 'BACKLOG 8·13, 무시·노쇼·기다림 설계 8' },
    { no: 34, q: '제가 대신 정해 둔 값을 그대로 둘까요?', screen: 'membership', state: 'free', on: ['news', 'conditions', 'room'],
      now: '확인받지 않고 정해 둔 것이 다섯입니다. ① 소식의 반응 그림 22가지. ② 연 소득 단계를 3천만, 5천만, 7천만, 1억 원에서 나눈 것. ③ 구독 권유를 거절하는 버튼 "한동안 묻지 않기". ④ 체험으로 받은 연결권도 만료되지 않는 것. ⑤ 첫 답장 뒤 신고로 끝낸 대화는 연결권을 쓴 것으로 보는 것.',
      options: ['이대로 확정', '바꿀 것만 알려 주기'],
      pick: '①~④는 이대로, ⑤는 바꾸기. 신고할 만큼 나쁜 일을 겪은 사람이 연결권까지 잃는 것은 부당하게 느껴집니다. 신고가 받아들여지면 돌려주는 편이 낫습니다.', from: 'BACKLOG 12' },
  ],
};
