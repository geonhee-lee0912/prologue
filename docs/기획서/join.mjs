/**
 * 가입과 프로필 — 화면·상태·규칙·정할 것. 적는 법은 letters.mjs 와 같다.
 *
 * 가입은 서버가 있어야 끝나므로 찍을 때는 "가입한 적 없는 계정" 같은 답만 화면 안에서 흉내 낸다.
 */
import { after, scenario } from '../../scripts/spec/shot.mjs';

const V2 = '컨셉 v2';
const SIGNUP = '가입 연결과 프로필 저장 설계';
const RULES = 'AGENTS.md';
const CONSENT = '/a03-login?mode=signup&step=consent';

/** 로그인된 것처럼 열쇠를 쥐여 준다 */
const signedIn = () => { window.app.find('lib/auth-storage.ts').authStorage.getAccessToken = async () => 'example'; };
/** 가입한 적 없는 계정을 고른 것처럼 — 본인인증까지 갈 수 있다 */
const newcomer = () => {
  const { api, ApiError } = window.app.find('lib/api.ts');
  api.loginKakao = async () => { throw new ApiError('KAKAO_NOT_REGISTERED', '', 401); };
  window.app.set({ signupChecked: ['terms', 'privacy', 'sensitive'] });
};
const checked = ids => `() => window.app.set({ signupChecked: ${JSON.stringify(ids)} })`;
const saved = () => {
  const { savedProfilePreview } = window.app.find('mock/saved-profile-preview.ts');
  window.app.example = patch => window.app.set({ signupProfile: { ...savedProfilePreview(true), introductionName: '서준', targetGender: '여성', ...patch } });
  window.app.set({ userName: '서준', me: { ...window.app.get().me, gender: 'male', age: 33 } });
  window.app.example({});
};
const conditions = value => `() => window.app.set({ conditions: ${JSON.stringify(value)} })`;
const VERIFIED = { level: 2, at: '2026-12-10T10:00:00+09:00' };
/** 정지된 계정으로 로그인한 것처럼 */
const suspendedLogin = () => {
  const { api, ApiError } = window.app.find('lib/api.ts');
  api.loginKakao = async () => { throw new ApiError('ACCOUNT_SUSPENDED', '', 403, { reason: 'conversation', inquiryPass: 'example' }); };
};
/** 개발용 인증 화면의 이름과 생년월일을 채운다 — 태어난 해로는 {account.minAge}세지만 생일이 하루 남은 사람 */
const fillIdentity = () => {
  const timer = setInterval(() => {
    const inputs = [...document.querySelectorAll('input')];
    if (inputs.length < 2) return;
    clearInterval(timer);
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    ['서준', '20071224'].forEach((value, i) => { set.call(inputs[i], value); inputs[i].dispatchEvent(new Event('input', { bubbles: true })); });
  }, 100);
};
/** 본인인증에서 정지된 채 탈퇴한 사람으로 확인된 것처럼 — 탈퇴한 사람은 사유를 남기지 않아 '그 밖'이다 */
const blockedRejoin = () => {
  const { api, ApiError } = window.app.find('lib/api.ts');
  api.identityStart = async () => ({ sessionId: 'example' });
  api.identityComplete = async () => { throw new ApiError('ACCOUNT_SUSPENDED', '', 403, { reason: 'other', inquiryPass: 'example' }); };
};
/** 본인인증에서 탈퇴할 때 확인 중인 신고가 있던 사람으로 확인된 것처럼 */
const heldRejoin = () => {
  const { api, ApiError } = window.app.find('lib/api.ts');
  api.identityStart = async () => ({ sessionId: 'example' });
  api.identityComplete = async () => { throw new ApiError('REJOIN_ON_HOLD', '', 403); };
};
/** 본인인증에서 나이가 안 된다고 확인된 것처럼 */
const underage = () => {
  const { api, ApiError } = window.app.find('lib/api.ts');
  api.identityStart = async () => ({ sessionId: 'example' });
  api.identityComplete = async () => { throw new ApiError('AGE_NOT_ELIGIBLE', '', 403); };
};
/** 업체를 연결하기 전의 실제 앱처럼 — 본인인증 안내가 뜬 뒤에만 개발용 화면을 끈다 */
const notReady = () => {
  const timer = setInterval(() => {
    if (!document.body.innerText.includes('왜 하나요')) return;
    clearInterval(timer);
    globalThis.__DEV__ = false;
  }, 100);
};
/** 본인인증에서 이미 카카오로 가입한 사람으로 확인된 것처럼 — 개발용 인증 화면의 이름과 생년월일도 채운다 */
const joinedBefore = () => {
  const { api, ApiError } = window.app.find('lib/api.ts');
  api.loginApple = async () => { throw new ApiError('APPLE_NOT_REGISTERED', '', 401); };
  api.identityStart = async () => ({ sessionId: 'example' });
  api.identityComplete = async () => { throw new ApiError('ALREADY_JOINED', '', 409, { provider: 'kakao' }); };
  const timer = setInterval(() => {
    const inputs = [...document.querySelectorAll('input')];
    if (inputs.length < 2) return;
    clearInterval(timer);
    const set = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
    ['서준', '19930517'].forEach((value, i) => { set.call(inputs[i], value); inputs[i].dispatchEvent(new Event('input', { bubbles: true })); });
  }, 100);
};
const PICK = ['카카오로 계속하기', '테스트 계정 1', '본인인증으로 계속'];

export default {
  lead: '카카오나 Apple 계정을 고르고, 약관에 동의하고, 본인인증을 마치면 기본 프로필을 적습니다. 프로필을 저장하면 가입이 끝나고 갈피를 만납니다.',
  flow: ['서비스 소개', '계정 고르기', '약관 동의', '본인인증', '기본 프로필', '홈'],
  screens: [
    {
      id: 'splash', title: '첫 화면', path: '앱을 켤 때',
      about: '로고가 잠깐 보인 뒤 갈 곳을 정합니다. 이 휴대폰에서 로그인한 적이 없거나 로그아웃했으면 서비스 소개로, 가입하다 멈췄으면 멈춘 단계로, 가입을 마쳤으면 홈으로 갑니다.',
      rules: [
        { text: '가입하다 앱을 닫아도 다시 켜면 남은 단계부터 이어집니다.', status: 'done', from: `${SIGNUP} 6.4` },
        { text: '이 화면에서 멈춰 세우지 않습니다. 로그인이 끝났으면 로그인 화면으로 보냅니다. 정지되거나 탈퇴한 계정이면 안내 없이 로그인을 지우고 서비스 소개부터 시작합니다.', status: 'done', from: '운영자 2026-12-27' },
        { text: '로그인은 마지막으로 앱을 쓴 날부터 90일 동안 이어집니다. 그 안에 켜면 다시 로그인하지 않습니다.', status: 'done', from: '운영자 2026-12-26' },
        { text: '앱 아이콘은 하늘빛 책갈피 끈으로 봉한 진한 코랄 책입니다. 크림 하트가 봉인처럼 놓이고, 바탕은 첫 화면의 옅은 빛에 크림을 섞었습니다. 아이폰과 안드로이드에 모두 넣었고, 다음에 앱을 새로 설치할 때부터 보입니다.', status: 'done', from: '운영자 2026-12-25' },
        { text: '프로필을 다 읽지 못해도 홈에는 들어갑니다. 기기에 남아 있던 내용을 먼저 보여 줍니다.', status: 'done', from: '코드 확인' },
      ],
      states: [
        { id: 'logo', name: '로고', note: '1초 남짓 보입니다.',
          shot: { setup: after(() => { const real = window.setTimeout; window.setTimeout = (fn, ms, ...a) => ms === 1200 ? 0 : real(fn, ms, ...a); }), go: '/a01-splash', fixed: true } },
        { id: 'offline', name: '연결 실패', note: '로그인은 되어 있는데 인터넷이 끊겼거나, 서버가 12초 안에 답하지 않거나, 서버에 오류가 났을 때입니다. 로고 위에 짧은 알림만 띄우고 4초마다 다시 연결합니다. 연결되면 저절로 넘어갑니다.',
          shot: { setup: after(signedIn, () => { window.app.find('lib/api.ts').api.getOnboardingStatus = async () => { throw new TypeError('offline'); }; }), go: '/a01-splash?entry=login', expect: '다시 연결하고 있어요' } },
      ],
    },
    {
      id: 'intro', title: '서비스 소개', path: '첫 화면 › 서비스 소개',
      about: '처음 온 사람에게 네 장으로 프롤로그를 소개합니다. 넘겨 보거나 바로 시작할 수 있습니다.',
      rules: [
        { text: '진열하지 않는다, 갈피가 주선한다, 서로 원할 때만 시작한다, 소개받은 뒤의 이야기는 갈피만 안다. 이 네 가지만 말합니다.', status: 'done', from: '운영자 검토 2026-12-06, 2026-12-27' },
        { text: '네 장은 제목 두 줄, 본문 두 줄이고 그림 크기와 글 위치가 같습니다.', status: 'done', from: '운영자 2026-12-27' },
        { text: '세 번째 그림은 다른 장과 화풍이 조금 다르지만 그대로 씁니다.', status: 'done', from: '운영자 2026-12-27' },
      ],
      states: [
        { id: 'one', name: '1장', shot: { go: '/a02-intro', expect: '건너뛰고 시작하기' }, note: '프로필을 진열하지 않는다는 약속입니다.' },
        { id: 'two', name: '2장', shot: { go: '/a02-intro', tap: ['다음'] }, note: '갈피가 AI라는 것을 여기서 처음 밝힙니다.' },
        { id: 'three', name: '3장', shot: { go: '/a02-intro', tap: ['다음', '다음'] }, note: '두 사람이 모두 원할 때만 대화가 시작됩니다.' },
        { id: 'four', name: '4장', shot: { go: '/a02-intro', tap: ['다음', '다음', '다음'], expect: '시작하기' }, note: '소개를 넘긴 이유와 만난 뒤의 느낌을 모두 갈피에게 말할 수 있다고 알립니다. 버튼은 "시작하기"로 바뀝니다.' },
      ],
    },
    {
      id: 'login', title: '계정 고르기', path: '서비스 소개 › 시작하기 · 로그인',
      about: '카카오와 Apple 두 가지뿐입니다. 가입과 로그인이 같은 버튼을 씁니다.',
      rules: [
        { text: '고른 계정으로 먼저 로그인해 보고, 가입한 적이 없을 때만 약관으로 갑니다.', status: 'done', from: `${SIGNUP} 6.1` },
        { text: '한 사람은 계정 하나만 가집니다. 카카오로 가입한 사람이 Apple로 다시 가입하려 하면 본인인증에서 막고, 그 자리에서 "카카오로 계속하기" 버튼을 보여 줍니다. 반대도 같습니다.', status: 'done', from: '운영자 2026-12-27' },
        { text: '맨 아래에는 저작권 표시를 둡니다. 연도는 해가 바뀌면 저절로 바뀝니다.', status: 'done', from: '운영자 2026-12-27' },
        { text: '작은 앱 아이콘을 제목 위에 둡니다. 카카오와 Apple 버튼은 두 회사가 정한 노란색과 검은색 그대로 씁니다.', status: 'done', from: '운영자 2026-12-27' },
        { text: '카카오와 Apple에 실제로 연결하는 일은 남았습니다. 지금은 개발용 테스트 계정을 고릅니다.', status: 'todo', when: '업체 등록 뒤', from: 'BACKLOG 5·6·12' },
        { text: '탈퇴한 사람은 바로 다시 가입할 수 있습니다. 이용이 정지된 사람은 탈퇴해도 {privacy.rejoinBlockYears}년 동안 막습니다. 로그인으로는 알 수 없어서, 본인인증을 마친 순간 막고 그 자리에서 확인창으로 알립니다. 정지된 사람은 정지 확인창을, 확인 중인 신고가 있는 사람은 "아직 다시 가입할 수 없어요"와 확인이 보통 끝나는 기간을 봅니다. 두 경우 모두 계정 고르기 화면으로 돌아갑니다(나이가 안 될 때도 같습니다). 신고가 있다는 말은 하지 않습니다. 사진은 본인인증 화면에 있습니다.', status: 'done', from: '운영자 2026-12-25' },
        { text: '카카오 말풍선과 Apple 로고는 두 회사가 나눠 주는 공식 그림입니다. 그림의 모양과 색은 바꾸지 않습니다.', status: 'done', from: '운영자 2026-12-27, 두 회사 디자인 지침' },
      ],
      states: [
        { id: 'signup', name: '가입', shot: { go: '/a03-login?mode=signup', expect: '카카오로 계속하기' }, note: '카카오와 Apple 중 하나를 고릅니다.' },
        { id: 'back', name: '로그인', shot: { go: '/a03-login?mode=login', expect: 'BraveShine' }, note: '가입할 때 고른 계정으로 들어갑니다.' },
        { id: 'suspended', name: '정지된 계정', shot: { setup: suspendedLogin, go: '/a03-login?mode=login', tap: ['카카오로 계속하기', '테스트 계정 1'], expect: '이용이 정지된 계정이에요' }, note: '정지된 사람이 직접 로그인하거나 다시 가입하려 할 때만 "이용이 정지된 계정이에요"라는 확인창이 뜹니다. 버튼은 "닫기"와 "문의하기"입니다.',
          rules: [
            { text: '알림창에는 정지됐다는 사실과 문의할 곳만 적습니다. 정지 사유는 문의 화면에서 큰 갈래로만 알립니다. 누가 신고했는지 짐작할 수 있는 말은 하지 않습니다.', status: 'done', from: '운영자 2026-12-27' },
            { text: '"문의하기"를 누르면 "계정 정지 문의"를 쓰는 화면이 열립니다. 로그인하지 않아도 보낼 수 있습니다.', status: 'done', from: '운영자 2026-12-27' },
          ] },
        { id: 'suspended-inquiry', name: '계정 정지 문의', shot: { setup: suspendedLogin, go: '/a03-login?mode=login', tap: ['카카오로 계속하기', '테스트 계정 1', '문의하기'], fixed: true, expect: '정지 사유' }, note: '알림창에서 "문의하기"를 누르면 열리는 화면입니다. 정지 사유를 큰 갈래로 알리고 문의를 받습니다. 자세한 규칙은 상점·설정·안전의 "서비스 이용 문의"에 있습니다.' },
      ],
    },
    {
      id: 'consent', title: '약관 동의', path: '계정 고르기 › 약관 동의',
      about: '필수 셋과 선택 하나입니다. 민감정보는 다른 동의와 섞지 않고 따로 받습니다.',
      rules: [
        { text: '필수는 이용약관, 개인정보, 민감정보입니다. 셋에 모두 동의해야 본인인증으로 갑니다. 서버도 한 번 더 확인합니다.', status: 'done', from: `${SIGNUP} 6.2` },
        { text: '광고 알림은 선택입니다. 동의하지 않은 것도 기록으로 남깁니다.', status: 'done', from: `${SIGNUP} 6.2` },
        { text: '약관과 동의서의 정식 문장은 아직 없습니다. 내용 검토와 확정은 나중에 변호사 검토를 받아 합니다. 그 전까지 받은 동의는 "초안"이라고 표시해 남깁니다.', status: 'todo', when: '변호사 검토 뒤', from: 'BACKLOG 12, 운영자 2027-01-02' },
      ],
      states: [
        { id: 'none', name: '동의 전', shot: { setup: after(checked([])), go: CONSENT, expect: '본인인증으로 계속' }, note: '버튼이 꺼져 있습니다. 미리 체크해 두지 않습니다.' },
        { id: 'partial', name: '일부 동의', shot: { setup: after(checked(['terms', 'privacy'])), go: CONSENT }, note: '필수가 하나라도 빠지면 버튼이 켜지지 않습니다.' },
        { id: 'required', name: '필수만 동의', shot: { setup: after(checked(['terms', 'privacy', 'sensitive'])), go: CONSENT }, note: '광고에 동의하지 않아도 계속할 수 있습니다.' },
        { id: 'all', name: '모두 동의', shot: { setup: after(checked(['terms', 'privacy', 'sensitive', 'advertising'])), go: CONSENT }, note: '"모두 동의"에는 선택 항목도 들어간다고 곁에 적습니다.' },
        { id: 'cancelled', name: '본인인증을 그만둔 뒤', note: '체크한 약관은 그대로 두고 다시 시작하게 합니다.',
          shot: { setup: after(newcomer, () => {
            const timer = setInterval(() => {
              if (!document.body.innerText.includes('본인인증 하기')) return;
              clearInterval(timer);
              [...document.querySelectorAll('[aria-label="뒤로"]')].at(-1).click();
            }, 100);
          }), go: CONSENT, tap: ['본인인증으로 계속'], expect: '본인인증을 취소했어요.' } },
      ],
    },
    {
      id: 'consent-document', title: '약관 자세히 보기', path: '약관 동의 › 항목',
      about: '항목마다 무엇에 동의하는지 읽습니다. 읽은 자리에서 바로 동의하고 돌아갈 수 있습니다.',
      rules: [
        { text: '설정과 고객센터에서 열면 읽기만 합니다. 동의 버튼은 가입할 때만 보입니다.', status: 'done', from: '코드 확인' },
      ],
      states: [
        { id: 'sensitive', name: '민감정보', shot: { setup: after(checked([])), go: '/signup-documents/sensitive?from=signup', expect: '동의하고 돌아가기' },
          note: '갈피와의 대화, 국외 AI 업체, 종교 등록을 나누어 설명합니다.',
          rules: [{ text: '대화가 이름과 연락처를 지운 채 국외 AI 업체로 간다는 것을 여기서 알립니다. 따로 동의받지 않고 공개합니다.', status: 'done', from: `운영자 결정 2026-12-06, ${RULES} 10.2c` }] },
        { id: 'terms', name: '이용약관', shot: { setup: after(checked([])), go: '/signup-documents/terms?from=signup' }, note: '정식 문장이 없어 요약 한 줄만 보입니다.' },
        { id: 'privacy', name: '개인정보', shot: { setup: after(checked(['privacy'])), go: '/signup-documents/privacy?from=signup' }, note: '이미 동의했으면 버튼이 "돌아가기"로 바뀝니다.' },
        { id: 'advertising', name: '광고 알림', shot: { setup: after(checked([])), go: '/signup-documents/advertising?from=signup' }, note: '동의하지 않아도 가입하고 소개를 받을 수 있다고 적습니다.' },
      ],
    },
    {
      id: 'identity', title: '본인인증', path: '약관 동의 › 본인인증',
      about: '성인인지, 이미 가입한 사람인지 확인합니다. 왜 하고 무엇을 남기는지 먼저 알립니다.',
      rules: [
        { text: '이름은 확인에만 쓰고 남기지 않습니다. 생년월일은 만 나이를 세는 데만 쓰고, 다른 사용자와 운영 도구에는 나이 숫자만 보입니다. 탈퇴하면 지웁니다. 그 밖에는 성별과 알아볼 수 없게 바꾼 휴대폰 번호만 남깁니다.', status: 'done', from: `${RULES} 10.1, 운영자 2027-01-02` },
        { text: '나이는 어디서나 만 나이입니다. 편지와 내 프로필, 운영 도구 모두 한국 날짜로 생일이 지났는지까지 셉니다. 생년월일 칸이 생기기 전에 가입한 사람은 태어난 해로 셉니다.', status: 'done', from: '운영자 2027-01-02' },
        { text: '계정은 본인인증을 마쳐야 생깁니다. 그 전에 그만두면 계정도 동의 기록도 생기지 않습니다.', status: 'done', from: '코드 확인' },
        { text: '실제 본인인증 업체와의 연결은 남았습니다. 지금은 개발용 화면에 이름·생년월일·성별을 적습니다.', status: 'todo', when: '업체 계약 뒤', from: 'BACKLOG 12' },
      ],
      states: [
        { id: 'guide', name: '안내', shot: { setup: after(checked(['terms', 'privacy', 'sensitive'])), go: CONSENT, tap: ['본인인증으로 계속'], expect: '왜 하나요' }, note: '업체 화면으로 가기 전에 보여 줍니다.' },
        { id: 'test', name: '개발용 인증', shot: { setup: after(newcomer), go: '/a03-login?mode=signup', tap: [...PICK, '본인인증 하기'], expect: '인증 끝내기' }, note: '업체 화면 자리입니다. 실제 앱에는 이 화면이 들어가지 않습니다.' },
        { id: 'joined', name: '이미 가입한 사람', shot: { setup: after(newcomer, joinedBefore), go: '/a03-login?mode=signup', tap: ['Apple로 계속하기', '테스트 계정 1', '본인인증으로 계속', '본인인증 하기', '남성', '인증 끝내기'], expect: '한 사람이 계정 하나만' },
          note: '카카오로 가입한 사람이 Apple로 다시 가입하려 할 때입니다. 가입한 쪽 버튼 하나만 보여 줍니다.',
          rules: [
            { text: '가입한 계정으로 들어가면 바로 앱이 열립니다. 약관과 본인인증을 다시 하지 않습니다.', status: 'done', from: '운영자 2026-12-27' },
            { text: '가입한 계정을 쓸 수 없게 된 사람을 위한 문의 버튼은 두지 않습니다. 운영자가 로그인 계정을 바꿔 줄 수 없어서입니다. 드문 일이라 앱스토어의 고객지원 연락처로 받습니다.', status: 'done', from: '운영자 2026-12-27' },
            { text: '같은 카카오라도 가입할 때와 다른 카카오 계정을 고르면 "가입할 때 쓴 계정이 아니에요"라고 알리고 이 화면에 머뭅니다.', status: 'done', from: '운영자 2026-12-27의 뜻을 따름' },
          ] },
        { id: 'not-ready', name: '인증 준비 중', shot: { setup: after(newcomer, notReady), go: '/a03-login?mode=signup', tap: [...PICK, '본인인증 하기'], expect: '본인인증 준비 중' }, note: '업체를 연결하기 전에 실제 앱을 열면 "본인인증 준비 중"이라는 알림만 나오고 가입할 수 없습니다.' },
        { id: 'underage', name: '가입할 수 없는 나이', shot: { setup: after(newcomer, underage, fillIdentity), go: '/a03-login?mode=signup', tap: [...PICK, '본인인증 하기', '남성', '인증 끝내기'], expect: '가입할 수 없어요' }, note: '"가입할 수 없어요. 만 {account.minAge}세 이상만 가입할 수 있어요."라고 알립니다. 정지나 신고로 막힌 때와 같이 계정 고르기 화면으로 돌아갑니다.',
          rules: [{ text: '만 나이로 셉니다. 한국 날짜로 생일이 지났는지까지 보고, 태어난 해로는 {account.minAge}세여도 생일 전이면 막습니다. 사진은 생일을 하루 앞둔 사람입니다.', status: 'done', from: '운영자 2027-01-02' }] },
        { id: 'rejoin-blocked', name: '정지로 막힘', shot: { setup: after(newcomer, blockedRejoin, fillIdentity), go: '/a03-login?mode=signup', tap: [...PICK, '본인인증 하기', '남성', '인증 끝내기'], expect: '이용이 정지된 계정이에요' }, note: '이용이 정지된 채 탈퇴하고 {privacy.rejoinBlockYears}년이 지나지 않은 사람입니다. 계정 고르기 화면으로 돌아가, 정지된 사람이 로그인할 때와 같은 확인창이 뜹니다. "문의하기"를 누르면 정지 사유가 "이용 약속을 지키지 않았어요."로만 보입니다.' },
        { id: 'rejoin-held', name: '신고 확인 중', shot: { setup: after(newcomer, heldRejoin, fillIdentity), go: '/a03-login?mode=signup', tap: [...PICK, '본인인증 하기', '남성', '인증 끝내기'], expect: '아직 다시 가입할 수 없어요' }, note: '탈퇴할 때 확인 중인 신고가 있던 사람입니다. 정지로 막힌 때와 같이 계정 고르기 화면으로 돌아가 "아직 다시 가입할 수 없어요"라고 알립니다. 보통 {privacy.rejoinHoldNoticeDays}일 안에 끝난다는 것, 결과에 따라 다시 가입하기 어려울 수도 있다는 것, 며칠 뒤 다시 시도하라는 것을 함께 적습니다. 신고라는 말은 쓰지 않고, 문의하기 버튼도 없습니다.',
          rules: [
            { text: '끝나도 알릴 방법이 없습니다. 계정도 연락처도 없어서, 본인이 다시 시도해야 결과를 압니다. 정지로 끝나면 그날부터 {privacy.rejoinBlockYears}년 동안 막습니다.', status: 'done', from: '코드 확인' },
            { text: '신고를 {privacy.rejoinHoldNoticeDays}일 안에 처리하는 것은 운영 약속입니다. 넘기면 안내와 실제가 어긋납니다.', status: 'done', from: '운영자 2027-01-02' },
          ] },
      ],
    },
    {
      id: 'write-profile', title: '기본 프로필 쓰기', path: '본인인증 › 기본 프로필 · 내 프로필 › 프로필 편집',
      about: '가입의 마지막 단계입니다. 편지에 담길 기본 정보와 사진을 적습니다. 취향과 내 이야기는 나중에 갈피와 채웁니다.',
      rules: [
        { text: '대표 사진 한 장, 현재 활동, 키, 주 생활권, MBTI, 연애 속도, 흡연, 음주, 혼인 상태, 학력은 꼭 적습니다. 내 소개와 종교는 선택입니다.', status: 'done', from: `${SIGNUP} 6.4` },
        { text: '나이와 성별은 본인인증 결과를 쓰고 고칠 수 없습니다.', status: 'done', from: `${SIGNUP} 5.1` },
        { text: '소개받고 싶은 성별은 가입할 때 묻지 않고 반대 성별로 둡니다. 나중에 소개 설정이나 프로필 편집에서 바꿉니다.', status: 'done', from: `${SIGNUP} 5.1` },
        { text: '미혼은 인증하지 않고 본인이 적은 대로 받습니다.', status: 'done', from: `${V2} 6` },
        { text: '편지에 쓸 이름은 가입할 때 묻지 않습니다. 첫 편지를 준비할 때 갈피가 닉네임을 권하기로 했는데 아직 만들지 않았습니다. 프로필 편집에서 직접 적지 않은 사람은 상대에게 이름 없이 보입니다.', status: 'fix', on: ['letter'], from: '최종 사용자 정보 설계표, 코드 확인' },
        { text: '올린 사진을 검사하는 장치가 아직 없습니다. 어떤 사진이든 바로 쓰입니다.', status: 'todo', from: '코드 확인, BACKLOG 9' },
      ],
      states: [
        { id: 'empty', name: '처음', shot: { setup: after(scenario('firstRun')), go: '/me/write-profile', expect: '저장하고 홈으로' }, note: '무엇이 남았는지 버튼 위에 적습니다.' },
        { id: 'partial', name: '몇 개 남음', note: '빠진 항목의 이름을 앞에서 둘까지 보여 줍니다.',
          shot: { setup: after(scenario('firstRun'), saved, () => window.app.example({ mbti: '', smoking: '' })), go: '/me/write-profile', expect: '2개 항목을 더 확인해 주세요' } },
        { id: 'children', name: '자녀가 있을 때', note: '혼인 상태에 따라 묻는 항목이 늘어납니다. 미혼을 고르면 자녀를 묻지 않습니다.',
          shot: { setup: after(scenario('firstRun'), saved, () => window.app.example({ marriage: '이혼', children: '있음' })), go: '/me/write-profile', expect: '직접 양육하나요?' } },
        { id: 'religion', name: '종교 고르기', shot: { setup: after(scenario('firstRun')), go: '/me/write-profile', tap: ['등록 안 함', '불교'], fixed: true, expect: '동의하고 저장' },
          note: '종교를 고르면 버튼이 "동의하고 저장"으로 바뀝니다. 고르는 것이 곧 동의가 되지 않게 했습니다.',
          rules: [
            { text: '종교는 따로 동의했을 때만 저장하고, 동의를 거두면 바로 지웁니다. 편지에는 싣지 않습니다.', status: 'done', from: `${SIGNUP} 5.2` },
          ] },
        { id: 'preview-first', name: '미리보기 · 첫 편지', shot: { setup: after(saved), go: '/me/write-profile', tap: ['미리보기'], fixed: true, expect: '상대에게 보이는 모습' },
          note: '쓰던 자리에서 상대에게 보일 모습을 확인합니다. 첫 편지에는 이름과 대표 사진만 담깁니다.' },
        { id: 'preview-shared', name: '미리보기 · 서로 동의한 뒤', shot: { setup: after(saved), go: '/me/write-profile', tap: ['미리보기', '서로 동의한 뒤'], fixed: true },
          note: '두 사람이 모두 공개에 동의하면 보이는 모습입니다.' },
        { id: 'edit', name: '프로필 편집', shot: { setup: after(saved), go: '/me/write-profile?mode=edit', expect: '수정한 내용 저장' },
          note: '편집에서는 소개용 이름, 원하는 상대, 정치 성향, 취미, 직접 적는 조건, 이메일이 더 열립니다.',
          rules: [
            { text: '직접 적은 항목마다 편지에 공개할지 따로 고릅니다. 처음에는 꺼져 있습니다.', status: 'done', from: `${SIGNUP} 5.3` },
            { text: '공개를 켜도 로그인한 계정의 편지에는 학교, 연봉, 주거, 회사 네 가지만 실립니다. 직급, 전공, 학력 구분, 체형, 취미, 추가 활동, 정치 성향은 켜도 가지 않습니다. 미리보기에는 가는 것처럼 보입니다.', status: 'fix', on: ['letter-preview', 'letter'], from: `${SIGNUP} 5.3, 코드 확인` },
            { text: '정치 성향은 "이번 앱 실행 동안만 보관해요"라고 안내하지만, 로그인한 계정에서는 서버에 저장합니다. 안내를 고쳐야 합니다.', status: 'fix', from: '코드 확인' },
          ] },
        { id: 'save-failed', name: '저장 실패', note: '적은 내용은 그대로 두고 까닭을 한 줄로 알린 뒤 버튼을 "다시 시도"로 바꿉니다. 사진 올리기 실패, 빠진 항목, 로그인 끝남, 연결 불안정을 나누어 말합니다. 서버가 있어야 나오는 상태라 사진은 없습니다.' },
      ],
    },
    {
      id: 'my-profile', title: '내 프로필', path: '홈 › 내 프로필',
      about: '내가 적은 모습을 보고, 프로필 편집과 내 이야기, 편지 미리보기로 갑니다.',
      rules: [
        { text: '이 화면은 나만 봅니다. 다른 사람이 내 프로필을 찾아 들어오는 길은 없습니다.', status: 'done', from: `${RULES} 하드룰 1` },
        { text: '로그인한 계정에서도 이름 자리에 예시 이름 "지은"이 나옵니다. 홈, 설정, 편지도 같습니다.', status: 'fix', on: ['home', 'my-settings', 'letter'], from: 'BACKLOG 13, 코드 확인' },
      ],
      states: [
        { id: 'empty', name: '비었을 때', shot: { setup: after(scenario('waiting')), go: '/me/profile', expect: '프로필 편집' }, note: '사진 자리가 비어 있습니다.' },
        { id: 'filled', name: '채운 뒤', shot: { setup: after(saved), go: '/me/profile', expect: '프로필 편집' }, note: '사진과 소개, 기본 정보가 한 화면에 모입니다.' },
      ],
    },
    {
      id: 'conditions', title: '조건 정보', path: '설정 › 조건 정보',
      about: '재직과 연 소득을 다룹니다. 인증하면 갈피만 알고, 소개 기준으로 쓸지와 편지에 담을지는 따로 고릅니다.',
      rules: [
        { text: '세 겹은 따로 움직입니다. 인증은 갈피가 아는 것, 상대 기준은 후보를 거르는 것, 편지에 담기는 상대에게 보이는 것입니다.', status: 'demo', from: `${V2} 6` },
        { text: '내가 인증한 조건만 상대 기준으로 걸 수 있습니다. 내 단계가 그보다 낮아도 됩니다.', status: 'demo', from: `${V2} 6` },
        { text: '키, 체형, 종교, 학력처럼 인증하지 않는 것은 기준으로 걸 수 없습니다. 갈피가 대화에서 선호로 듣습니다.', status: 'demo', from: `${RULES} 하드룰 8` },
        { text: '인증 업체 연결과 서버 저장이 남았습니다. 실제 소개에서는 이 기준으로 아무도 거르지 않습니다.', status: 'todo', when: '업체 계약 뒤', from: 'BACKLOG 12' },
      ],
      states: [
        { id: 'none', name: '인증 전', shot: { setup: after(scenario('waiting'), conditions({})), go: '/me/conditions' }, note: '인증하기 전에는 기준도 공개도 고를 수 없습니다.' },
        { id: 'fee', name: '인증하기 · 비용 안내', shot: { setup: after(scenario('waiting'), conditions({})), go: '/me/conditions', tap: ['인증하기'], expect: '멤버십이 아니면' },
          note: '공개하지 않아도 누군가의 기준에 맞는지는 알려질 수 있다고 시작 전에 알립니다.',
          rules: [{ text: '멤버십에는 인증 비용이 들어 있고, 무료 사용자는 확인에 드는 실제 비용만 냅니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 6` }] },
        { id: 'checking', name: '확인 중', shot: { setup: after(scenario('waiting'), conditions({ income: { checking: { since: '2026-12-23T18:00:00+09:00', paid: 'membership' } } })), go: '/me/conditions', expect: '제출한 서류를 확인하고 있어요' }, note: '"모의" 버튼은 개발용입니다. 실제 앱에는 보이지 않습니다.' },
        { id: 'verified', name: '인증만 함', shot: { setup: after(scenario('waiting'), conditions({ employment: { verified: { ...VERIFIED, level: 0 } }, income: { verified: VERIFIED } })), go: '/me/conditions', expect: '편지에 담지 않아요. 갈피만 알아요.' },
          note: '기준과 공개는 꺼진 채로 시작합니다.' },
        { id: 'set', name: '기준과 공개를 켬', shot: { setup: after(scenario('waiting'), conditions({ employment: { verified: { ...VERIFIED, level: 0 }, visible: true }, income: { verified: VERIFIED, filter: 1, visible: true } })), go: '/me/conditions', expect: '소개 편지에 단계와 인증한 달이 담겨요.' },
          note: '기준을 걸면 소개가 늦어질 수 있다고 그 자리에서 알립니다.',
          rules: [{ text: '편지에는 정확한 금액이 아니라 단계와 인증한 달만 담깁니다.', status: 'demo', from: `${V2} 5.6` }] },
      ],
    },
    {
      id: 'verifications', title: '내 인증', path: '설정 › 조건 정보 › 본인·얼굴 인증 결과',
      about: '가입할 때 한 본인인증과 추가 인증의 결과를 봅니다.',
      rules: [
        { text: '본인인증을 마치면 편지에 "신원 인증"이 붙습니다.', status: 'done', from: '코드 확인(서버의 편지 응답)' },
        { text: '앱을 켜 둔 채 15분이 지나면 이 화면에서 "다시 로그인해 주세요"가 나옵니다. 첫 화면은 고쳤고 여기는 남았습니다.', status: 'fix', when: '출시 전', from: '코드 확인' },
        { text: '얼굴 인증은 줄만 있고 앱에서 할 수 있는 곳이 없습니다. 대표 사진과 셀피를 견주는 방식은 정해졌고 업체 연결이 남았습니다.', status: 'todo', when: '업체 계약 뒤', from: '결정 2026-11-29 에이픽' },
      ],
      states: [
        { id: 'guest', name: '로그인 전', shot: { go: '/my/j03-verifications', expect: '로그인하고 내 인증 확인' }, note: '결과 대신 로그인 버튼을 둡니다.' },
        { id: 'loaded', name: '본인인증을 마침', note: '누르면 확인한 날짜가 펼쳐집니다.',
          shot: { setup: after(signedIn, () => { window.app.find('lib/api.ts').api.getMyVerifications = async () => ({ identityVerified: true, identityVerifiedAt: '2026-12-20T19:05:00+09:00', faceMatchStatus: 'not_submitted', faceVerifiedAt: null, ageVerified: true, mannerPledgeAgreed: false, mannerPledgeAgreedAt: null, singlePledgeAgreed: false, singlePledgeAgreedAt: null, employmentVerificationStatus: 'not_submitted', employmentVerifiedAt: null }); }), go: '/my/j03-verifications', tap: ['본인인증'] } },
        { id: 'failed', name: '불러오지 못함', shot: { setup: after(signedIn, () => { window.app.find('lib/api.ts').api.getMyVerifications = async () => { throw new TypeError('offline'); }; }), go: '/my/j03-verifications', expect: '인증 상태를 불러오지 못했어요' }, note: '다시 불러오는 버튼을 둡니다.' },
      ],
    },
  ],
  policy: [
    { title: '가입 자격과 본인인증', rules: [
      { text: '만 {account.minAge}세 이상만 가입합니다. 학벌, 소득, 직업 같은 조건은 가입 자격으로 쓰지 않습니다.', status: 'done', from: `${RULES} 하드룰 8` },
      { text: '모두 본인인증을 마쳐야 하고, 한 사람은 계정 하나만 가집니다.', status: 'done', from: `${SIGNUP} 6.1` },
      { text: '기본 본인인증 비용은 서비스가 냅니다.', status: 'todo', when: '업체 계약 뒤', from: `${V2} 6` },
      { text: '얼굴 인증, 관계 설문, 매너·미혼 서약은 가입에서 뺐습니다.', status: 'done', from: `${SIGNUP} 6.4` },
      { text: '거짓으로 미혼이라고 적은 사람을 신고하는 사유와 제한은 아직 없습니다.', status: 'todo', from: 'BACKLOG 12' },
    ] },
    { title: '동의와 민감정보', rules: [
      { text: '민감정보 동의는 다른 동의와 나누어 받습니다. 갈피가 먼저 묻지는 않지만 대화에서 나올 수 있기 때문입니다.', status: 'done', from: `${RULES} 10.2b` },
      { text: '민감정보 동의를 거두면 갈피와 대화할 수 없고 새 소개 대상에서도 빠집니다.', status: 'done', from: '코드 확인' },
      { text: '종교와 정치 성향은 항목마다 따로 동의받습니다. 종교는 갈피가 짝을 찾을 때만 참고하고, 정치 성향은 짝 찾기에 쓰지 않습니다.', status: 'done', from: '소개 엔진과 편지 설계 8' },
      { text: '개인정보 처리방침의 본문이 아직 없습니다. 국외 AI 업체와 자동으로 정하는 기준도 여기에 적어야 합니다.', status: 'todo', when: '출시 전', from: `BACKLOG 12, ${RULES} 10.2c·10.2d` },
    ] },
    { title: '프로필과 공개 범위', rules: [
      { text: '생활권, 나이, 하는 일, 키, 흡연·음주, 혼인·자녀, MBTI, 연애 속도, 내 소개는 두 사람이 모두 공개에 동의하면 늘 보입니다.', status: 'done', from: `${SIGNUP} 5.3` },
      { text: '회사, 학교, 연봉, 주거 같은 조건은 본인이 켠 것만 보입니다.', status: 'done', from: `${RULES} 하드룰 2` },
      { text: '내 소개에 적은 연락처는 편지에서 지웁니다.', status: 'done', from: `${RULES} 10.1` },
      { text: '갈피가 대화에서 들은 값은 본인이 확인하기 전에 편지에 싣지 않기로 했습니다. 지금은 결혼 의향과 자녀 의향처럼 늘 보이는 항목이 확인 없이 실립니다.', status: 'fix', on: ['write-profile', 'letter'], from: `${SIGNUP} 5.3, 코드 확인` },
      { text: '이메일은 나만 봅니다.', status: 'done', from: `${SIGNUP} 5.3` },
    ] },
    { title: '조건 정보', rules: [
      { text: '재직과 연 소득만 인증합니다. 학력은 본인이 적은 대로만 받고 기준으로 걸 수 없습니다.', status: 'demo', from: '운영자 결정 2026-12-06' },
      { text: '기준을 걸면 그 조건을 인증한 사람만 소개됩니다.', status: 'demo', from: `${V2} 6` },
      { text: '상대가 공개하지 않은 조건이 내 기준에 맞으면 편지에는 숫자 없이 "원하신 조건은 갈피가 확인했어요"만 보입니다.', status: 'demo', from: `${V2} 6` },
      { text: '회사명과 연봉은 프로필에 직접 적어 공개할 수도 있고 조건 정보에서 인증할 수도 있어 길이 둘입니다.', status: 'ask', from: 'BACKLOG 12' },
    ] },
  ],
  asks: [
    { no: 3, first: true, q: '인증하지 않은 회사명과 연봉을 편지에 실을까요?', screen: 'write-profile', on: ['conditions', 'letter-preview'], state: 'edit',
      now: '프로필에 직접 적은 회사명과 연봉은 공개를 켜면 인증 없이 편지에 실립니다. 조건 정보에서 인증하면 단계와 인증한 달이 실리게 되어 있어, 같은 것을 두 곳에서 다르게 말합니다.',
      options: ['인증한 것만 싣고 직접 적는 칸은 빼기', '둘 다 싣고 "직접 적음"과 "인증"을 구분해 보이기'],
      pick: '인증한 것만 싣기. 연봉을 부풀려 적는 일을 막고, 조건을 한 곳에서만 다룹니다. 학교와 주거는 인증할 방법이 없으니 "직접 적음"으로 둡니다.', from: 'BACKLOG 12, 컨셉 v2 5.6·6' },
    { no: 33, q: '사진에서 외모 취향을 배우는 일을 언제, 어떻게 할까요?', screen: 'write-profile', state: 'edit', on: ['letter'],
      now: '사진은 아직 짝을 고르는 데 쓰지 않습니다. 쓰려면 사진 분석 동의를 따로 받고 사진을 밖의 AI 업체에 보내야 합니다. 후보로 본 업체가 소개팅에 쓰는 것을 허락하는지도 확인하지 못했습니다.',
      options: ['출시 뒤로 미루고, 넘긴 이유를 말로만 배우기', '업체 조건을 확인해 출시 전에 넣기'],
      pick: '출시 뒤로 미루기. 넘김이 쌓이기 전에는 배울 것이 적고, 얼굴 사진을 밖으로 보내는 일은 법률 확인이 먼저입니다.', from: '결정 2026-11-29 프로필 사진과 개인별 외모 취향, BACKLOG 13' },
  ],
};
