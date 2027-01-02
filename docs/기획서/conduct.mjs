/** 무시·노쇼·기다림 — 화면·상태·규칙·정할 것. 쓰는 법은 letters.mjs 의 머리말과 같다. */
import { after, scenario } from '../../scripts/spec/shot.mjs';

const V2 = '컨셉 v2';
const WAIT = '무시·노쇼·기다림 설계';
const RULES = 'AGENTS.md';

/** 로그인한 계정의 상태 — app.standing 은 서버가 주는 내 소개 상태, app.line 은 갈피가 놓은 말 */
const account = () => {
  const { app } = window;
  app.get().loadScenario('waiting');
  app.standing = patch => app.set({ serverLetters: true, serverStanding: { slowedUntil: null, noShow: null, leadWithStory: false, ...patch } });
  const { GALPI_COPY } = app.find('galpi/copy.js');
  // 예시 계정에만 있는 "다음 소개 받기" 줄은 로그인한 계정에 없다
  app.set({ interview: { ...app.get().interview, completed: false } });
  app.line = (key, quickReply) => app.set({ galpiMessages: [...app.get().galpiMessages.filter(m => m.kind === 'text'),
    { id: `line-${key}`, kind: 'text', from: 'galpi', at: new Date(Date.now() - 60_000).toISOString(), text: GALPI_COPY.conduct[key], ...(quickReply ? { quickReply } : {}) }] });
};
const NOTICE = '/me/no-show-notice';
const CHAT = '/galpi/chat';
const passHelp = () => { const { app } = window; app.get().loadScenario('passStreak'); app.get().refreshLetterWait(); };

export default {
  lead: '서로 수락해 놓고 말없이 사라지거나 약속에 나오지 않는 일이 거듭되면 새 소개가 줄거나 잠시 멈춥니다. 벌이 아니라 기다리는 사람을 지키는 약속입니다. 오래 기다린 사람에게는 갈피가 먼저 말을 겁니다.',
  flow: ['미리 알림', '답 없이 지나감', '거듭되면 편지가 줄어듦', '노쇼 안내와 사정 말하기', '다시 소개'],
  screens: [
    {
      id: 'slowed', title: '편지가 줄었을 때', path: '갈피 대화방',
      about: '답 없이 지나간 연결이 거듭되면 갈피가 한 번 말하고, 입력창 위에 끝나는 날을 보여 줍니다.',
      rules: [
        { text: '어느 연결 때문인지, 몇 번이었는지는 말하지 않습니다. 짐작으로 상대를 탓하지 않게 하려는 것입니다.', status: 'done', from: `${WAIT} 4.3` },
        { text: '바로 알리지 않고 다음 월요일 아침 {conduct.noticeFromKstHour}시가 지나 말합니다. 편지도 그 월요일부터 줄어듭니다.', status: 'done', from: `${WAIT} 4.2·4.3` },
        { text: '받은 편지, 나누던 대화, 약속은 그대로입니다. 다른 사람에게는 보이지 않습니다.', status: 'done', from: `${WAIT} 4.2` },
        { text: '잠금 화면에 남이 볼 수 있어 알림은 보내지 않습니다.', status: 'done', from: '코드 확인(그날의 말 놓기)' },
      ],
      says: [['편지가 줄기 시작할 때', 'conduct.slowed']],
      states: [
        { id: 'told', name: '갈피의 말과 위의 줄', shot: { setup: after(account, () => { window.app.standing({ slowedUntil: '2027-01-19T15:00:00.000Z' }); window.app.line('slowed'); }), go: CHAT, fixed: true, expect: '새 편지가 조금 줄었어요' },
          note: '로그인한 계정의 모습입니다. 이 줄은 끝나는 날에 사라집니다.',
          rules: [{ text: '예시 계정은 "첫 메시지에 답하지 못한 연결이 두 번 있어서"라고 까닭까지 말합니다. 로그인한 계정은 말하지 않습니다.', status: 'demo', from: '코드 확인(입력창 위의 줄)' }] },
      ],
    },
    {
      id: 'no-show-notice', title: '만남에 관한 안내', path: '갈피 대화방 또는 설정 › 만남에 관한 안내',
      about: '만남에 나오지 않았다는 이야기가 있었을 때, 소개를 멈추기 전에 본인에게 먼저 알리고 사정을 듣습니다.',
      rules: [
        { text: '이야기가 있었다는 것과 멈출 날만 알립니다. 누가, 언제, 몇 번 알렸는지는 알리지 않습니다.', status: 'done', from: `${RULES} 10.2 예외` },
        { text: '사정은 {conduct.noShowAppealDays}일 안에 한 번, {conduct.noShowAppealMaxChars}자까지 보냅니다. 갈피가 아니라 사람이 읽습니다.', status: 'done', from: `${V2} 4.4` },
        { text: '확실하지 않으면 받아들입니다. 읽는 사람은 두 사람의 대화를 보지 않습니다.', status: 'done', from: `${WAIT} 5.2` },
        { text: '최근에 만나기로 한 사람이 한 명뿐이면 누가 알렸는지 짐작할 수 있습니다. 월요일에 모아 알려 때를 흐리는 데까지만 합니다.', status: 'done', from: `${WAIT} 5.1` },
      ],
      says: [['안내가 생겼을 때', 'conduct.noShowNotice'], ['사정을 읽은 뒤', 'conduct.appealResult']],
      states: [
        { id: 'chat', name: '갈피 대화방', shot: { setup: after(account, () => { window.app.standing({ noShow: { stage: 'notice', pauseFrom: '2026-12-24T01:00:00.000Z' } }); window.app.line('noShowNotice'); }), go: CHAT, fixed: true, expect: '만남에 관한 안내가 있어요' },
          note: '갈피의 말에는 무슨 일인지 적지 않습니다. 입력창 위의 줄을 누르면 안내가 열립니다.' },
        { id: 'settings', name: '설정', shot: { setup: after(account, () => { window.app.standing({ noShow: { stage: 'notice', pauseFrom: '2026-12-24T01:00:00.000Z' } }); }), go: '/settings', fixed: true, expect: '확인 필요' },
          note: '안내가 있는 동안에만 설정에 이 줄이 생깁니다.' },
        { id: 'notice', name: '사정 말하기', shot: { setup: after(account, () => { window.app.standing({ noShow: { stage: 'notice', pauseFrom: '2026-12-24T01:00:00.000Z' } }); }), go: NOTICE, expect: '사정이 있었다면 알려 주세요' },
          note: '이 동안에는 소개가 멈추지 않습니다.',
          rules: [
            { text: '건강 이야기와 연락처는 저장할 때 가립니다. 자세히 적지 않아도 된다고 미리 말합니다.', status: 'done', from: `${WAIT} 5.1` },
            { text: '보내지 못하면 쓴 글을 남겨 두고 다시 누를 수 있습니다.', status: 'done', from: `${WAIT} 9.5` },
          ] },
        { id: 'reviewing', name: '읽는 중', shot: { setup: after(account, () => { window.app.standing({ noShow: { stage: 'reviewing' } }); }), go: NOTICE, fixed: true, expect: '사람이 직접 읽고 판단해요.' },
          note: '결과가 나올 때까지 멈추지 않습니다.',
          rules: [{ text: '언제까지 답을 준다는 약속은 없습니다.', status: 'ask', from: '코드 확인(사정을 보낸 뒤의 단계)' }] },
        { id: 'accepted', name: '받아들임', shot: { setup: after(account, () => { window.app.standing({ noShow: { stage: 'accepted' } }); }), go: NOTICE, fixed: true, expect: '소개는 그대로 이어져요.' },
          note: '{conduct.noShowResultVisibleDays}일 동안 보이고 사라집니다.' },
        { id: 'rejected', name: '예정대로 멈추기로', shot: { setup: after(account, () => { window.app.standing({ noShow: { stage: 'notice', pauseFrom: '2026-12-24T01:00:00.000Z', appealRejected: true } }); }), go: NOTICE, fixed: true, expect: '예정대로 멈추기로 했어요.' },
          note: '{conduct.noShowAppealDays}일이 지나기 전에 결과가 나왔을 때입니다. 다시 보낼 수는 없습니다.' },
        { id: 'paused', name: '멈춤', shot: { setup: after(account, () => { window.app.standing({ noShow: { stage: 'paused', until: '2027-01-16T01:00:00.000Z' } }); }), go: NOTICE, fixed: true, expect: '새 소개를 잠시 멈췄어요' },
          note: '날이 지나면 저절로 풀립니다.',
          rules: [
            { text: '멈춘 동안 새 편지를 받지 않고, 다른 사람에게 소개되지도 않습니다. 이미 온 편지와 대화, 약속은 그대로입니다.', status: 'done', from: `${WAIT} 5.1` },
            { text: '"미리 알린 약속은 세지 않아요"라고 말하지만, 대화로만 말하고 약속을 취소하지 않으면 다음 날 질문이 가고 셀 수 있습니다.', status: 'ask', from: '코드 확인(다음 날 질문은 취소되지 않은 약속에 간다)' },
          ] },
        { id: 'none', name: '안내가 없을 때', shot: { setup: after(account, () => { window.app.standing({}); }), go: NOTICE, fixed: true, expect: '지금은 안내할 일이 없어요' }, note: '예전 알림을 눌러 들어왔을 때만 보입니다.' },
      ],
    },
    {
      id: 'waiting-note', title: '기다림 카드', path: '갈피 대화방',
      about: '편지가 오래 없으면 갈피가 먼저 사실을 말하고, 넓혀 볼 수 있는 길을 보여 줍니다.',
      rules: [
        { text: '편지를 받을 수 있던 날로 {waiting.noLetterDays}일이 차면 한 번 놓습니다. 계속 없으면 다시 {waiting.noLetterDays}일마다 한 번입니다.', status: 'done', from: `${WAIT} 6.2` },
        { text: '며칠을 기다렸는지, 왜 없었는지는 말하지 않습니다.', status: 'done', from: `${WAIT} 3` },
        { text: '기준을 넓힐지는 본인이 정합니다. 그대로 기다려도 된다고 말합니다.', status: 'done', from: `${V2} 3.5` },
        { text: '방금 편지를 받은 사람과 노쇼 안내 중인 사람에게는 놓지 않습니다.', status: 'done', from: `${WAIT} 6.5·9.2` },
      ],
      says: [['기다림이 길어질 때', 'conduct.waiting']],
      states: [
        { id: 'account', name: '로그인한 계정', shot: { setup: after(account, () => { window.app.standing({}); window.app.line('waiting', { type: 'waiting_note', options: [], answeredKey: null }); }), go: CHAT, fixed: true, expect: '소개 기준 보기' }, note: '소개 설정으로 가는 길만 보여 줍니다.' },
        { id: 'member', name: '구독 중(예시)', shot: { setup: after(scenario('longWait'), () => window.app.get().refreshLetterWait()), go: CHAT, fixed: true, expect: '기다려 주신 만큼' },
          note: '예시 계정에서만 보이는 모습입니다.',
          rules: [
            { text: '구독 중에 {waiting.noLetterDays}일을 기다리면 구독을 {waiting.rewardDays}일 늘립니다. 한 결제 기간에 {waiting.rewardsPerPeriod}번까지입니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 3.5` },
            { text: '가벼운 소개를 권하는 줄은 예시 계정에만 있습니다.', status: 'demo', from: `${WAIT} 3` },
          ] },
      ],
    },
    {
      id: 'pass-help', title: '같이 다듬기 카드', path: '갈피 대화방',
      about: '편지가 이어서 넘겨졌을 때 갈피가 같이 다듬을지 먼저 묻습니다. 얼굴이나 키는 말하지 않습니다.',
      rules: [
        { text: '{waiting.passStreakForHelp}번 이어서 넘겨지면 한 번만 묻습니다. 같은 흐름에서 다시 묻지 않습니다.', status: 'done', from: `${WAIT} 6.4` },
        { text: '왜 넘겨졌는지는 갈피도 모르므로 아는 척하지 않습니다.', status: 'done', from: `${V2} 3.6` },
        { text: '상대가 답하지 않아 닫힌 편지는 넘겨진 것으로 치지 않습니다.', status: 'done', from: `${WAIT} 6.1` },
        { text: '알림은 보내지 않습니다. 대화방을 열었을 때 보입니다.', status: 'done', from: '코드 확인(그날의 말 놓기)' },
      ],
      says: [['이어서 넘겨졌을 때', 'conduct.passHelp']],
      states: [
        { id: 'ask', name: '묻기', shot: { setup: after(passHelp), go: CHAT, fixed: true, expect: '같이 볼래요' }, note: '답하지 않고 다른 이야기를 해도 됩니다.' },
        { id: 'yes', name: '같이 볼래요', shot: { setup: after(passHelp), go: CHAT, tap: ['같이 볼래요'], expect: '이야기 먼저 보여 주기' },
          note: '사진과 소개 이야기를 고치러 가거나, 이야기를 먼저 보여 주게 바꿉니다.',
          rules: [{ text: '"이야기 먼저 보여 주기"를 켜면 상대가 받는 편지에서 실제로 순서가 바뀝니다.', status: 'done', from: `${WAIT} 6.4` }] },
        { id: 'no', name: '괜찮아요', shot: { setup: after(passHelp), go: CHAT, tap: ['괜찮아요'], fixed: true, expect: '필요하면 언제든 말해 주세요.' }, note: '여기서 멈춥니다.' },
      ],
    },
    {
      id: 'gathering', title: '출시 전 모이는 기간', path: '갈피 대화방',
      about: '처음에는 소개 없이 앱을 엽니다. 사람이 모이는 동안 갈피와 이야기하며 기다립니다.',
      rules: [
        { text: '모이는 동안 갈피와의 대화는 누구나 무료이고 횟수를 세지 않습니다. 구독 이야기도 꺼내지 않습니다.', status: 'done', from: `${V2} 8` },
        { text: '소개는 운영자가 켜야 열립니다. 그 전에는 짝을 찾지 않습니다.', status: 'done', from: '코드 확인(소개 여는 스위치)' },
        { text: '모인 정도를 비율로 보여 줍니다. 인원 수와 여는 기준은 앱에 적지 않습니다.', status: 'demo', when: '운영 도구에 비율을 넣는 자리를 만든 뒤', from: `${V2} 8, BACKLOG 12` },
        { text: '로그인한 계정에는 비율이 보이지 않습니다. 소개 준비를 마쳤을 때 갈피가 말로만 알립니다.', status: 'todo', when: '출시 전', from: 'BACKLOG 12' },
      ],
      says: [['소개 준비를 마쳤을 때', 'introReadyGathering']],
      states: [
        { id: 'progress', name: '모이는 중', shot: { setup: after(scenario('gathering')), go: CHAT, fixed: true, expect: '소개가 열리기까지' },
          note: '예시 계정입니다. "모의 +12%"는 개발할 때만 보입니다.',
          rules: [{ text: '모이는 동안 구독과 연결권을 팔지 않습니다.', status: 'demo', from: `${V2} 8` }] },
        { id: 'opened', name: '소개가 열린 순간', shot: { setup: after(scenario('gathering'), () => window.app.get().setMockLaunchProgress(100)), go: CHAT, fixed: true, expect: '소개가 열렸어요.' },
          note: '예시 계정입니다. 준비를 마친 사람은 다시 묻지 않고 바로 기다리기 시작합니다.',
          rules: [
            { text: '로그인한 계정에는 소개가 열렸다고 알리는 말이 아직 없습니다. 기다리던 사람은 첫 편지가 와야 압니다.', status: 'todo', when: '소개를 열기 전', from: '코드 확인(서버에 여는 순간의 말이 없음)' },
            { text: '소개를 연 뒤에 준비를 마친 사람도 "사람이 충분히 모이면 열려요"라는 말을 듣습니다. 여는 날 함께 바꿔야 합니다.', status: 'fix', on: ['galpi-chat'], when: '소개를 열기 전', from: '코드 확인(소개 준비를 마쳤을 때의 말)' },
          ] },
      ],
    },
  ],
  policy: [
    { title: '무시로 세는 것', rules: [
      { text: '편지: 둘 다 프로필을 열었고 상대가 닫히기 {conduct.ignoreMinDecideHours}시간 전까지 수락했는데, 내가 수락도 넘기기도 하지 않았을 때.', status: 'done', from: `${WAIT} 4.1` },
      { text: '첫인사: 서로 수락하고 {credit.firstGreetingHours}시간 동안 아무도 말하지 않았을 때. 두 사람 모두 셉니다.', status: 'done', from: `${V2} 4.2` },
      { text: '첫 답장: 상대의 첫 메시지에 {credit.firstReplyHours}시간 안에 답하지 않았을 때.', status: 'done', from: `${V2} 4.2` },
      { text: '사라짐: 대화하다 답이 끊겨, 남겨진 사람이 "끝난 것 같아요"를 눌렀을 때.', status: 'done', from: `${V2} 4.2` },
    ] },
    { title: '무시로 세지 않는 것', rules: [
      { text: '넘기기, 정중히 끝내기, 기한 전에 끝낸 대화.', status: 'done', from: `${WAIT} 4.1` },
      { text: '편지를 열지 않았거나 프로필 공개에 답하지 않은 것.', status: 'done', from: `${WAIT} 4.1` },
      { text: '내가 신고했거나 기한 전에 차단한 상대와의 일. 받아들여지지 않은 신고는 빼지 않습니다.', status: 'done', from: `${WAIT} 4.1` },
      { text: '기한 전에 탈퇴했거나 이용이 멈춘 상대와의 일.', status: 'done', from: `${WAIT} 4.1` },
    ] },
    { title: '무시가 거듭되면', rules: [
      { text: '{conduct.ignoreWindowDays}일 안에 {conduct.ignoreRepeatCount}번이면 다음 월요일부터 {conduct.ignorePenaltyDays}일 동안 편지가 줄어듭니다.', status: 'done', from: `${V2} 4.3` },
      { text: '구독 중이면 한 주 상한이 {conduct.ignoreWeeklyCapCut}통 줄고, 무료는 {conduct.freeIgnoreIntervalDays}일에 한 통이 됩니다. 소개에서 아주 빠지지는 않습니다.', status: 'done', from: `${WAIT} 4.2` },
      { text: '한 번 무시할 때마다 연결권 한 장을 잃고, 기다린 상대는 돌려받습니다. 구독 중이면 다음 연결 한 번은 연결권이 필요합니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 4.3` },
      { text: '프로필 공개와 수락 버튼 곁에서 미리 알립니다.', status: 'done', from: `${WAIT} 4.3` },
    ] },
    { title: '노쇼', rules: [
      { text: '만난 다음 날 질문에 "상대가 나오지 않았어요"라고 답할 때만 셉니다. 한 번으로는 아무 일도 없습니다.', status: 'done', from: `${V2} 4.4` },
      { text: '{conduct.noShowWindowDays}일 안에 서로 다른 {conduct.noShowDistinctPartners}명이 그렇게 답하면 안내하고, 사정이 없으면 {conduct.noShowAppealDays}일 뒤 {conduct.noShowPauseDays}일 동안 새 소개를 멈춥니다.', status: 'done', from: `${V2} 4.4` },
      { text: '안내는 다음 월요일 아침 {conduct.noticeFromKstHour}시가 지나 갑니다. 예시 계정은 바로 안내합니다.', status: 'done', from: `${WAIT} 5.1` },
      { text: '약속 시각 전에 취소한 약속은 세지 않습니다. 직전에 취소해도 같습니다.', status: 'done', from: `${WAIT} 5.1` },
      { text: '안내 전에 내가 신고했거나 약속 전에 차단한 상대의 답은 세지 않습니다. 되갚듯 누르는 것을 막습니다.', status: 'done', from: `${WAIT} 5.1` },
      { text: '노쇼는 무시 횟수에 넣지 않습니다.', status: 'done', from: `${WAIT} 4.1` },
    ] },
    { title: '기다리는 사람', rules: [
      { text: '소개가 열려 있고 편지를 받을 수 있던 날만 셉니다. 쉬는 날, 답할 편지가 있는 날, 이번 주 편지를 다 받은 날은 빼고 셉니다. 그래서 달력보다 늦게 찹니다.', status: 'done', from: `${WAIT} 6.2` },
      { text: '상대가 답하지 않아 닫힌 편지는 받은 편지로 치지 않고, 기다린 날도 이어서 셉니다.', status: 'done', from: `${WAIT} 6.1` },
      { text: '넘겨졌거나 상대가 사라진 뒤 {membership.hardMomentRestDays}일 동안 갈피가 구독 이야기를 꺼내지 않습니다.', status: 'done', from: `${WAIT} 7` },
      { text: '노쇼 안내, 편지가 준다는 말, 같이 다듬기, 기다림이 겹치면 하루에 하나만 이 순서로 말합니다.', status: 'done', from: `${WAIT} 6.5` },
    ] },
  ],
  asks: [
    { no: 8, first: true, q: '대화로만 "못 가요"라고 말한 약속은 어떻게 할까요?', screen: 'no-show-notice', on: ['meeting-detail', 'after-meeting'], state: 'paused',
      now: '안내 화면은 "미리 알린 약속은 세지 않아요"라고 말합니다. 실제로는 약속을 취소하거나 바꿔야 빠집니다. 갈피가 대화를 읽지 않아 말로만 알린 것은 알 수 없습니다.',
      options: ['안내를 "약속을 취소하거나 바꿔 주세요"로 고치기', '지금 말 그대로 두고 사정에서 듣기'],
      pick: '안내를 "약속을 취소하거나 바꿔 주세요"로 고치기. 앱이 지킬 수 있는 말만 하게 됩니다.', from: '무시·노쇼·기다림 설계 5.1' },
    { no: 21, q: '사정을 언제까지 읽어 준다고 말할까요?', screen: 'no-show-notice', on: ['admin-appeals', 'admin-appeal'], state: 'reviewing',
      now: '사정을 보내면 사람이 읽을 때까지 소개가 멈추지 않고, 화면은 언제 결과가 나오는지 말하지 않습니다. 운영자가 읽지 않으면 끝없이 "읽고 있어요"에 머뭅니다.',
      options: ['날을 정해 화면에 적기', '날은 적지 않고 운영자만 기한을 두기', '지금처럼 두기'],
      pick: '날은 적지 않고 운영자만 기한을 두기. 기다리는 동안 본인에게 손해가 없어 약속까지 할 필요는 없습니다. 운영 도구에서 오래된 것부터 보입니다.', from: '무시·노쇼·기다림 설계 5.2' },
    { no: 27, q: '설계를 승인한 뒤 더한 문구를 이대로 확정할까요?', screen: 'no-show-notice', on: ['introduction-settings'], state: 'notice',
      now: '다섯 가지입니다. "사정을 보내지 못했어요. 연결을 확인하고 다시 눌러 주세요.", "바꾼 설정을 저장하지 못했어요. 연결을 확인하고 다시 눌러 주세요.", "사정을 보낼 수 있는 때가 지났어요.", "사정은 {conduct.noShowAppealMaxChars}자까지 적을 수 있어요.", 설정 줄의 "확인했어요".',
      options: ['이대로 확정', '고칠 말을 알려 주기'],
      pick: '이대로 확정. 모두 짧은 실패 안내입니다.', from: 'BACKLOG 13' },
  ],
};
