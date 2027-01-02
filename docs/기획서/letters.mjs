/**
 * 소개 편지 — 화면·상태·규칙·정할 것.
 *
 * 규칙의 status: done 앱에 있음(서버까지) · demo 화면만(예시로만 움직임) · todo 아직 · ask 정할 것
 * 숫자는 {introduction.letterExpiryHours} 처럼 정책 이름으로 적는다. shot 은 찍는 법(scripts/spec/capture.mjs)이다.
 */
import { after } from '../../scripts/spec/shot.mjs';

const V2 = '컨셉 v2';
const ENGINE = '소개 엔진과 편지 설계';
const WAIT = '무시·노쇼·기다림 설계';
const RULES = 'AGENTS.md';

/** 예시 편지를 놓고 그 화면을 연다 */
const letterShot = (setup, extra) => ({ setup, go: '/letter/L-one', ...extra });
const one = () => {
  const { app } = window;
  app.get().loadScenario('letterOne');
  app.letter = patch => app.set({ letters: app.get().letters.map(l => ({ ...l, ...patch })) });
  app.partner = patch => app.set({ letters: app.get().letters.map(l => ({ ...l, profiles: { b: { ...l.profiles.b, ...patch } } })) });
};
export default {
  lead: '갈피가 잘 맞는 두 사람을 찾으면, 두 사람에게 같은 순간 편지를 한 통씩 보냅니다. 서로 프로필을 열고, 서로 좋다고 하면 대화가 시작됩니다.',
  flow: ['편지 도착', '소개 이유 읽기', '서로 프로필 공개', '수락 또는 넘기기', '대화 시작'],
  screens: [
    {
      id: 'letter-arrival', title: '편지 도착', path: '갈피 대화방',
      about: '편지는 갈피 대화방으로 옵니다. 답할 때까지 대화방 위에 고정되고, 닫히면 한 줄만 남습니다.',
      rules: [
        { text: '두 사람에게 같은 순간 한 통씩 갑니다. 먼저 보낸 사람은 없습니다.', status: 'done', from: `${V2} 3.1` },
        { text: '아직 답하지 않은 편지가 있으면 다음 편지가 오지 않습니다. 수락하고 기다리는 동안에는 올 수 있습니다.', status: 'done', from: `${ENGINE} 3` },
        { text: '하루 {introduction.dailyCap}통, 한 주에 무료 {introduction.weeklyCapByPlan.free}통 · 구독 {introduction.weeklyCapByPlan.member}통이 상한입니다. 약속하는 개수가 아닙니다.', status: 'done', from: `${V2} 3.2` },
        { text: '편지가 가는 시간대가 정해져 있지 않아 새벽에도 올 수 있습니다. 푸시를 붙이면 알림도 그때 갑니다.', status: 'ask', from: '코드 확인(소개 회차는 매시 5분, 시간 제한 없음)' },
        { text: '편지함과 지난 소개 모음은 없습니다.', status: 'done', from: `${RULES} 16` },
      ],
      says: [
        ['편지가 올 때', 'letter.arrived'], ['닫히기 24시간 전', 'letter.reminder24'], ['닫히기 12시간 전', 'letter.reminder12'],
        ['서로 수락했을 때', 'letter.connected'], ['상대가 넘겼을 때', 'letter.partnerPassed'], ['내가 답하지 않아 닫힐 때', 'letter.expired'],
        ['상대가 답하지 않아 닫힐 때', 'letter.partnerSilent'], ['이유 없이 넘겼을 때', 'letter.passAsk'], ['이유를 남겼을 때', 'letter.passThanks'],
      ],
      states: [
        { id: 'arrived', name: '도착', shot: { setup: after(one), go: '/galpi/chat', fixed: true, expect: '편지 열기' },
          note: '편지와 함께 갈피가 한마디 건넵니다. 휴대폰 푸시는 아직 가지 않습니다.' },
        { id: 'home', name: '홈에서 보기', shot: { setup: after(one), go: '/friends' },
          note: '홈의 갈피 자리에 새 편지가 왔다는 표시가 보입니다.' },
        { id: 'closed-line', name: '닫힌 뒤', shot: { setup: after(one, () => window.app.letter({ status: 'partnerDeclined' })), go: '/galpi/chat', fixed: true, expect: '상대가 이번 소개를 넘겼어요.' },
          note: '편지는 다시 열 수 없고 한 줄만 남습니다.',
          rules: [
            { text: '상대가 넘기면 넘겼다는 사실만 보이고, 이유는 보이지 않습니다. 갈피도 이유를 받지 않습니다.', status: 'done', from: `${RULES} 10.2` },
            { text: '상대가 답하지 않아 닫힌 편지는 내가 받은 편지로 세지 않습니다.', status: 'done', from: `${WAIT} 6` },
          ] },
      ],
    },
    {
      id: 'letter', title: '소개 편지', path: '갈피 대화방 › 편지',
      about: '소개 이유를 먼저 읽고, 서로 동의하면 전체 프로필이 열립니다. 그다음에 대화할지 정합니다.',
      rules: [
        { text: '편지는 {introduction.letterExpiryHours}시간 동안 열려 있습니다. 누구에게나 같고, 상대가 먼저 답해도 줄지 않습니다.', status: 'done', from: `${V2} 3.3` },
        { text: '닫히기 24시간 전과 12시간 전에 갈피가 남은 시간만 알립니다. "상대가 기다려요" 같은 말은 쓰지 않습니다.', status: 'done', from: `${V2} 3.3` },
        { text: '점수, 후보 수, 상대가 갈피에게 한 말은 어디에도 보이지 않습니다.', status: 'done', from: `${RULES} 하드룰 2` },
        { text: '언제든 넘길 수 있습니다. 오른쪽 위에서 차단·신고로 들어갑니다.', status: 'done', from: `${ENGINE} 5` },
        { text: '로그인한 계정은 서로 동의하기 전의 편지에서 차단·신고를 할 수 없습니다. "상대를 찾을 수 없어요"라고 나옵니다.', status: 'fix', on: ['safety', 'report'], when: '출시 전에 고칠 것', from: '코드 확인' },
      ],
      states: [
        { id: 'open', name: '편지 읽기', shot: letterShot(after(one), { expect: '프로필 공개에 동의하기' }),
          note: '예시 계정에서는 이름, 대표 사진 한 장, 갈피가 쓴 소개 이유까지 보입니다.',
          rules: [
            { text: '로그인한 계정에서는 두 사람이 모두 동의하기 전까지 이름과 사진이 오지 않습니다. 앱 안내와 다릅니다.', status: 'ask', from: '코드 확인(서버의 편지 응답)' },
            { text: '두 사람 모두 동의해야 전체 프로필이 열립니다. 한쪽만 동의하면 아무것도 더 보이지 않습니다.', status: 'done', from: `${ENGINE} 3` },
            { text: '답 없이 지나가는 일이 거듭되면 편지가 줄어든다는 안내를 버튼 곁에 미리 보여 줍니다.', status: 'done', from: `${WAIT} 3` },
          ] },
        { id: 'sharing', name: '상대 동의 대기', shot: letterShot(after(one, () => { window.app.letter({ status: 'sharingRequested' }); }), { expect: '상대의 공개 동의를 기다리고 있어요' }),
          note: '나는 동의했고 상대의 답을 기다립니다. 상대에게 재촉은 가지 않습니다.' },
        { id: 'withdraw', name: '그만두기 확인', shot: letterShot(after(one, () => { window.app.letter({ status: 'sharingRequested' }); }), { tap: ['이번 소개 그만두기'], expect: '이번 소개를 그만둘까요?' }),
          note: '편지가 닫히는 일이라 한 번 더 묻습니다.',
          rules: [{ text: '그만두기는 상대가 동의해 프로필이 열리기 전까지만 할 수 있습니다. 열린 뒤에는 넘기기로 답합니다.', status: 'done', from: `${ENGINE} 5` }] },
        { id: 'profile', name: '프로필 열림', shot: letterShot(after(one, () => { window.app.letter({ status: 'profileOpen', otherAgreedToShare: true }); }), { expect: '이야기 나눠볼게요' }),
          note: '사진 전부, 나이·생활권, 상대가 확인한 이야기가 열립니다. 아래로 굴려 끝까지 볼 수 있습니다.',
          rules: [
            { text: '나이·생활권·흡연·결혼 의향은 프로필이 열리면 늘 보입니다.', status: 'done', from: `${RULES} 조건 정보 3분류` },
            { text: '학교·회사·연봉·주거는 상대가 공개를 고른 항목만 보입니다.', status: 'done', from: `${RULES} 하드룰 8` },
            { text: '상대의 이야기는 상대가 직접 확인한 문장만 실립니다.', status: 'done', from: `${ENGINE} 8.5` },
          ] },
        { id: 'conditions', name: '조건 확인 표시', shot: letterShot(after(one, () => { window.app.partner({ conditionsConfirmed: true }); window.app.letter({ status: 'profileOpen', otherAgreedToShare: true }); }), { expect: '원하신 조건은 갈피가 확인했어요' }),
          note: '상대가 공개하지 않은 조건이 내 필터에 맞으면, 숫자 없이 확인했다는 말만 보입니다.',
          rules: [
            { text: '필터는 나도 인증한 조건에만 걸 수 있고, 걸면 그 조건을 인증한 사람만 소개됩니다.', status: 'todo', when: '조건 인증 업체를 정한 뒤', from: `${V2} 6` },
            { text: '공개하지 않아도 조건이 맞는지는 알려질 수 있다고 인증 전에 알립니다.', status: 'demo', from: `${V2} 6` },
          ] },
        { id: 'story-first', name: '이야기 먼저', shot: letterShot(after(one, () => { window.app.partner({ leadWithStory: true }); window.app.letter({ status: 'profileOpen', otherAgreedToShare: true }); }), { expect: '이야기 나눠볼게요' }),
          note: '상대가 이야기를 사진보다 먼저 보여 주기로 고른 편지입니다.',
          rules: [{ text: '보여 주는 순서는 그 프로필의 주인이 정합니다. "내 편지 미리보기"에서 켭니다.', status: 'done', from: `${WAIT} 6` }] },
        { id: 'ticket', name: '연결권 고르기', shot: letterShot(after(one, () => { window.app.letter({ status: 'profileOpen', otherAgreedToShare: true }); }), { tap: ['이야기 나눠볼게요'], fixed: true, expect: '연결권 선택' }),
          note: '무료 사용자가 수락할 때 보입니다. 구독 중이면 이 단계 없이 바로 수락합니다.',
          rules: [
            { text: '수락하면 연결권 한 장을 맡아 두고, 서로 수락한 뒤 첫 메시지에 첫 답장이 온 순간에만 씁니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 3.4` },
            { text: '상대가 넘기거나 답하지 않으면 그대로 돌아옵니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 4.3` },
            { text: '로그인한 계정은 지금 연결권 없이 수락합니다. 결제를 붙일 때 함께 잇습니다.', status: 'todo', when: '결제 작업 때', from: 'BACKLOG 13' },
          ] },
        { id: 'waiting', name: '수락하고 대기', shot: letterShot(after(one, () => { window.app.letter({ status: 'profileOpen', otherAgreedToShare: true }); window.app.get().answerLetter('L-one', 'accept', { ticketId: 'sample-regular' }); }), { expect: '님의 답을 기다리고 있어요' }),
          note: '내가 수락한 뒤 상대의 답을 기다립니다.',
          rules: [{ text: '상대도 수락하면 대화방이 열립니다. 첫인사와 첫 답장은 각각 {credit.firstGreetingHours}시간 안입니다.', status: 'done', from: `${V2} 3.3` }] },
        { id: 'connected', name: '서로 수락', shot: letterShot(after(one, () => { const { app } = window; app.letter({ status: 'profileOpen', otherAgreedToShare: true }); app.get().answerLetter('L-one', 'accept', { ticketId: 'sample-regular' }); app.get().simulateMutualAccept('L-one'); }), { expect: '대화하러 가기' }),
          note: '편지는 대화가 이어지는 동안 상대의 프로필로 남습니다.',
          rules: [{ text: '대화가 끝나면 편지와 사진도 함께 닫힙니다.', status: 'done', from: `${RULES} 16` }] },
        { id: 'reason', name: '넘긴 이유', shot: letterShot(after(one), { tap: ['이번 소개 넘기기'], fixed: true, expect: '이 말은 상대에게 전달되지 않아요. 서고에만 남아요.' }),
          note: '적지 않고 건너뛰어도 됩니다.',
          rules: [
            { text: '이유는 갈피만 보고 다음 편지를 고를 때 씁니다.', status: 'done', from: `${RULES} 하드룰 2` },
            { text: '건너뛰면 갈피가 대화방에서 한 번만 다시 묻습니다. 답하지 않아도 됩니다.', status: 'done', from: `${ENGINE} 7` },
            { text: '한 번 소개된 상대는 다시 소개되지 않습니다.', status: 'done', from: `${ENGINE} 4.2` },
          ] },
        { id: 'expired', name: '기한 지남', shot: letterShot(after(one, () => window.app.letter({ status: 'expired' })), { fixed: true, expect: '응답 기한이 지나 이번 소개가 끝났어요.' }),
          note: '사진과 글이 모두 닫힙니다.' },
        { id: 'choosing', name: '두 분 중 고르기', shot: { setup: after(() => window.app.get().loadScenario('letterTwo')), go: '/letter/L-two', fixed: true, expect: '어느 분 이야기를 먼저 들려드릴까요?' },
          note: '예전에 만든 화면입니다. 지금 서버는 이런 편지를 보내지 않습니다.',
          rules: [{ text: '이야기 한 줄만 보고 최대 {introduction.maxStoryChoices}명 중 한 분을 고릅니다. 고르지 않은 쪽은 열리지 않습니다.', status: 'demo', from: `${ENGINE} 2.5` }] },
      ],
    },
    {
      id: 'letter-stories', title: '이번 편지의 내 이야기', path: '내 편지 미리보기 › 진행 중인 소개',
      about: '이번 상대에게 어떤 이야기를 보여 줄지 내가 정합니다.',
      rules: [
        { text: '갈피가 문장을 제안하고, 내가 확인한 문장만 상대에게 보입니다.', status: 'done', from: `${ENGINE} 8.5` },
        { text: '제안은 "갈피가 기억하는 것"에서 내가 볼 수 있는 내용으로만 만듭니다.', status: 'done', from: `${ENGINE} 8.5` },
        { text: '이야기를 담지 않아도 소개는 이어집니다.', status: 'done', from: `${ENGINE} 3` },
      ],
      states: [
        { id: 'suggested', name: '갈피의 제안', shot: { setup: after(one), go: '/me/letter-stories/L-one', fixed: true, expect: '갈피가 제안한 문장' }, note: '그대로 담거나, 고치거나, 뺄 수 있습니다.' },
        { id: 'edit', name: '문장 고치기', shot: { setup: after(one), go: '/me/letter-stories/L-one', tap: ['문장 수정'], fixed: true, expect: '확인하고 담기' }, note: '내 말로 고쳐서 담습니다.' },
        { id: 'approved', name: '담은 뒤', shot: { setup: after(one), go: '/me/letter-stories/L-one', tap: ['이대로 담기'], fixed: true, expect: '내가 확인한 문장' }, note: '편지가 열려 있는 동안 다시 고치거나 뺄 수 있습니다.' },
      ],
    },
    {
      id: 'letter-preview', title: '내 편지 미리보기', path: '내 프로필 › 미리보기',
      about: '상대에게 내가 어떻게 소개되는지 미리 봅니다.',
      rules: [
        { text: '화면은 "대표 사진과 이름은 첫 편지에 담긴다"고 안내하지만, 서버는 서로 동의한 뒤에 보냅니다.', status: 'ask', from: '코드 확인(서버의 편지 응답)' },
        { text: '갈피에게 한 말은 실리지 않습니다.', status: 'done', from: `${RULES} 하드룰 2` },
        { text: '대표 사진이 없으면 소개가 시작되지 않습니다.', status: 'done', from: `${ENGINE} 8.5` },
      ],
      states: [
        { id: 'filled', name: '프로필이 있을 때', shot: { open: '/friends?preview=saved-profile', go: '/me/letter-preview', expect: '이야기 먼저 보여 주기' }, note: '상대가 보게 될 모습 그대로입니다.' },
        { id: 'empty', name: '프로필이 없을 때', shot: { setup: after(() => window.app.get().loadScenario('waiting')), go: '/me/letter-preview', fixed: true, expect: '내 기본 프로필 작성' }, note: '작성하러 가는 길만 보입니다.' },
      ],
    },
    {
      id: 'introduction-settings', title: '소개 설정', path: '설정 › 소개 설정',
      about: '누구를 소개받을지 기준을 정하고, 소개를 잠시 쉽니다.',
      rules: [
        { text: '성별과 나이는 서로 맞아야 하고, 만날 지역이 하나는 겹쳐야 소개됩니다.', status: 'done', from: `${ENGINE} 4.2` },
        { text: '먼 거리 만남을 어떻게 생각하는지 묻지만, 짝을 찾을 때는 아직 쓰지 않습니다.', status: 'ask', from: '코드 확인(소개 엔진의 거르기 규칙)' },
        { text: '내 기준은 상대에게 보이지 않습니다.', status: 'done', from: `${RULES} 하드룰 2` },
      ],
      states: [
        { id: 'on', name: '소개 받는 중', shot: { open: '/friends?preview=saved-profile', go: '/me/introduction-settings', expect: '새 소개를 받고 있어요' }, note: '기준을 고치고 아래 버튼으로 저장합니다.' },
        { id: 'paused', name: '쉬는 중', shot: { open: '/friends?preview=saved-profile', setup: after(() => window.app.set({ settings: { ...window.app.get().settings, pauseLetters: true } })), go: '/me/introduction-settings', expect: '새 소개를 쉬고 있어요' }, note: '서로에게 새로 소개되지 않습니다.',
          rules: [{ text: '쉬어도 받은 편지와 이어진 대화는 그대로입니다. 쉰 날은 기다린 날로 세지 않습니다.', status: 'done', from: `${V2} 3.5` }] },
      ],
    },
    {
      id: 'light-intro', title: '가벼운 소개', path: '갈피 대화방 › 가볍게 볼 분',
      about: '편지보다 확신이 덜한 상대를 사진 중심으로 한 분씩 보여 줍니다. 켠 사람끼리만 주고받습니다.',
      rules: [
        { text: '처음에는 꺼져 있습니다. 켜야 나도 보이고, 나도 받습니다.', status: 'demo', from: `${RULES} 하드룰 3` },
        { text: '그날 자정에 닫힙니다. 남은 인원은 숫자로 보여 주지 않습니다.', status: 'demo', from: '앱 IA 4.1' },
        { text: '가벼운 소개를 서버에 잇는 일은 아직 하지 않았습니다. 지금은 예시로만 움직입니다.', status: 'todo', when: '출시 전에 넣을지 정한 뒤', from: `${ENGINE} 2` },
      ],
      states: [
        { id: 'off', name: '꺼져 있을 때', shot: { setup: after(() => { const { app } = window; app.get().loadScenario('waiting'); app.set({ settings: { ...app.get().settings, lightIntroExposure: false } }); }), go: '/light-intro', fixed: true, expect: '현재 가벼운 소개를 쉬고 있어요.' }, note: '켜라고 권하지 않습니다.' },
        { id: 'one', name: '한 분 보기', shot: { setup: after(() => { const { app } = window; app.get().loadScenario('waiting'); app.set({ settings: { ...app.get().settings, lightIntroExposure: true } }); }), go: '/light-intro', fixed: true, expect: '확신은 덜해요.' }, note: '예시 계정이라 사진 자리에 사진이 없습니다.' },
        { id: 'pass', name: '넘길 때', shot: { setup: after(() => { const { app } = window; app.get().loadScenario('waiting'); app.set({ settings: { ...app.get().settings, lightIntroExposure: true } }); }), go: '/light-intro', tap: ['넘기기'], expect: '상대에게는 전달되지 않아요' }, note: '한마디는 골라도 되고 안 골라도 됩니다.' },
        { id: 'done', name: '다 봤을 때', shot: { setup: after(() => { const { app } = window; app.get().loadScenario('waiting'); app.set({ lightIntros: [], settings: { ...app.get().settings, lightIntroExposure: true } }); }), go: '/light-intro', fixed: true, expect: '오늘은 여기까지예요.' }, note: '언제 또 온다고 약속하지 않습니다.' },
      ],
    },
  ],
  policy: [
    { title: '누가 소개를 받나', rules: [
      { text: '본인인증, 대표 사진, 갈피와의 기본 대화, 만날 지역 확인을 모두 마친 사람만 소개됩니다.', status: 'done', from: `${ENGINE} 4.1·8.5` },
      { text: '성별·나이·만날 지역이 서로 맞아야 합니다. 차단한 사이와 이미 소개된 사이는 빠집니다.', status: 'done', from: `${ENGINE} 4.2` },
      { text: '조건 필터는 인증한 사람끼리만 걸고 걸립니다.', status: 'todo', when: '조건 인증 업체를 정한 뒤', from: `${V2} 6` },
      { text: '키·체형·종교·학력은 필터가 아니라 선호로만 받습니다.', status: 'done', from: `${V2} 6` },
    ] },
    { title: '짝은 어떻게 고르나', rules: [
      { text: '한 시간에 한 번, 오래 기다린 사람부터 짝을 찾습니다.', status: 'done', from: `${ENGINE} 4.3` },
      { text: '규칙으로 거른 뒤 갈피가 많아야 {introduction.llmCandidateLimit}명을 놓고 한 명을 고릅니다. 맞는 사람이 없으면 보내지 않습니다.', status: 'done', from: `${ENGINE} 4.4` },
      { text: '사람마다 하루 한 번까지 판단합니다. 새 후보가 생기면 그날 다시 봅니다.', status: 'done', from: `${ENGINE} 4.3` },
      { text: '넘김에서 외모 취향을 배우고 사진을 함께 봅니다.', status: 'todo', when: '사진 분석 방법을 정한 뒤', from: 'BACKLOG 13' },
      { text: '외모 취향은 그 사람의 소개에만 쓰고, 다른 사람의 노출 순서에는 쓰지 않습니다.', status: 'todo', when: '사진 분석과 함께', from: `${RULES} 13` },
    ] },
    { title: '몇 통, 얼마 동안', rules: [
      { text: '하루 {introduction.dailyCap}통. 한 주에 무료 {introduction.weeklyCapByPlan.free}통, 구독 {introduction.weeklyCapByPlan.member}통까지입니다. 한 주는 월요일에 시작합니다.', status: 'done', from: `${V2} 3.2` },
      { text: '편지 {introduction.letterExpiryHours}시간, 첫인사 {credit.firstGreetingHours}시간, 첫 답장 {credit.firstReplyHours}시간입니다.', status: 'done', from: `${V2} 3.3` },
      { text: '연결 한 번은 서로 수락하고 첫 메시지에 첫 답장이 온 순간입니다.', status: 'done', from: `${V2} 3.4` },
    ] },
    { title: '오래 기다린 사람', rules: [
      { text: '편지를 받을 수 있던 날로 {waiting.noLetterDays}일 동안 편지가 없거나 {waiting.passStreakForWiden}번 이어서 넘겨지면 기준을 조금 넓혀 봅니다. 성별·나이·지역 같은 필터는 넓히지 않습니다.', status: 'done', from: `${V2} 3.5` },
      { text: '{waiting.passStreakForHelp}번 이어서 넘겨지면 갈피가 사진과 이야기를 같이 다듬을지 묻습니다. 얼굴이나 키는 말하지 않습니다.', status: 'done', from: `${V2} 3.5` },
      { text: '구독 중에 {waiting.noLetterDays}일을 기다리면 구독을 {waiting.rewardDays}일 늘립니다. 한 결제 기간에 {waiting.rewardsPerPeriod}번까지입니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 3.5` },
    ] },
  ],
  asks: [
    { no: 1, first: true, q: '첫 편지에 상대의 이름과 대표 사진을 보여 줄까요?', screen: 'letter', on: ['letter-preview', 'write-profile'], state: 'open',
      now: '11월 결정과 앱의 안내는 "이름과 대표 사진을 먼저 보여 준다"입니다. 12월에 만든 서버는 두 사람이 모두 동의한 뒤에야 보냅니다. 이대로면 실제 사용자는 사진 없는 편지를 받는데, 앱은 사진을 볼 수 있다고 말합니다.',
      options: ['이름과 대표 사진을 먼저 보여 주기(서버를 고침)', '동의 전에는 이유만 보여 주기(앱의 안내와 화면을 고침)'],
      pick: '이름과 대표 사진을 먼저 보여 주기. 11월에 정한 방향이고, 얼굴을 보고 공개를 정하는 편이 공개한 뒤 넘겨지는 일을 줄입니다.', from: '결정 2026-11-08, 소개 엔진과 편지 설계 3·6' },
    { no: 10, first: true, q: '편지와 알림을 보내지 않는 시간을 둘까요?', screen: 'letter-arrival', on: ['notifications'],
      now: '한 시간에 한 번 짝을 찾고 바로 보내서, 새벽 3시에도 편지가 갑니다. 휴대폰 푸시는 아직 없지만 붙이면 같은 때에 갑니다. 갈피가 먼저 말을 거는 것은 이미 밤 {galpi.quietHours.startHour}시부터 아침 {galpi.quietHours.endHour}시까지 쉽니다.',
      options: ['밤에는 쉬고 아침에 보내기', '지금처럼 아무 때나'],
      pick: '밤에는 쉬고 아침에 보내기. 닫히기 전 알림이 밤에 걸리면 대화방에는 적고 푸시만 쉽니다.', from: '코드 확인' },
    { no: 17, q: '먼 거리도 괜찮다는 답을 짝 찾기에 쓸까요?', screen: 'introduction-settings',
      now: '소개 설정에서 묻기만 하고, 만날 지역이 하나도 겹치지 않으면 답과 관계없이 소개되지 않습니다.',
      options: ['둘 다 "괜찮아요"면 지역이 달라도 소개', '질문을 빼기', '지금처럼 두기'],
      pick: '둘 다 "괜찮아요"면 지역이 달라도 소개. 물어본 답이 실제로 쓰이고, 사람이 적은 초기에 후보가 넓어집니다.', from: '코드 확인' },
    { no: 18, q: '넘긴 상대를 나중에 다시 소개할 수 있게 할까요?', screen: 'letter', state: 'reason',
      now: '한 번 소개된 두 사람은 다시 소개되지 않습니다. 정책에는 "{introduction.passedExclusionDays}일 뒤에는 가능"이라는 값이 있지만 쓰이지 않습니다.',
      options: ['다시 소개하지 않기', '{introduction.passedExclusionDays}일 뒤에는 가능하게'],
      pick: '다시 소개하지 않기. 넘긴 사람이 또 나오면 갈피가 말을 듣지 않은 것처럼 느껴집니다. 쓰지 않는 값은 지웁니다.', from: '소개 엔진과 편지 설계 4.2' },
    { no: 13, first: true, q: '가벼운 소개를 출시 때 넣을까요?', screen: 'light-intro', on: ['my-settings'],
      now: '화면은 있지만 서버에 이어져 있지 않습니다.',
      options: ['출시 뒤로 미루기', '출시 전에 만들기'],
      pick: '출시 뒤로 미루기. 사람이 적은 초기에는 편지 하나에 집중하는 편이 낫습니다. 미루면 앱에서 들어가는 길을 숨깁니다.', from: '소개 엔진과 편지 설계 2' },
    { no: 15, q: '민감한 이야기가 편지에 섞일 수 있다고 미리 알릴까요?', screen: 'letter-stories',
      now: '건강·종교 같은 말은 저장할 때 가리고, 편지에는 내가 확인한 문장만 실립니다. 다만 직접 쓴 문장에 섞일 수 있다는 안내는 없습니다.',
      options: ['문장을 담는 곳에 한 줄 안내', '안내하지 않기'],
      pick: '문장을 담는 곳에 한 줄 안내. 개인정보보호법 제23조 조사에서 나온 제안입니다.', from: 'BACKLOG 12' },
    { no: 24, q: '편지에 쓰는 갈피의 말을 이대로 확정할까요?', screen: 'letter-arrival', on: ['letter'],
      now: '편지 도착·기한 알림·넘김 때 갈피가 하는 말은 아직 초안입니다. "편지 도착" 화면 아래에 모아 두었습니다.',
      options: ['이대로 확정', '고칠 말을 알려 주기'],
      pick: '읽어 보고 걸리는 말만 고치기.', from: 'BACKLOG 13' },
    { no: 35, q: '화면을 살펴볼 때 쓰는 예시 사진에 여성 사진을 넣을까요?', screen: 'letter-preview', state: 'filled',
      now: '예시 상대와 예시 회원의 사진이 모두 남성입니다. 여성 회원 "지은"의 편지 미리보기에도 남성 사진이 나옵니다. 실제 사용자에게는 자기 사진이 보여서 영향이 없습니다.',
      options: ['여성 예시 사진을 구해 넣기(내려받기나 생성은 승인 필요)', '지금 사진으로 두기'],
      pick: '넣기. 남성 회원이 받는 편지가 어떤 느낌인지 지금은 눈으로 볼 수 없습니다. 스토어에 올릴 화면 사진을 찍을 때도 필요합니다.', from: 'BACKLOG 12와 화면 확인' },
  ],
};
