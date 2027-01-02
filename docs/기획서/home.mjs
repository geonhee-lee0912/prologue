/**
 * 홈과 갈피 — 화면·상태·규칙·정할 것. 쓰는 법은 letters.mjs 머리글과 같다.
 */
import { after, scenario } from '../../scripts/spec/shot.mjs';

const V2 = '컨셉 v2';
const TALK = '갈피 대화 에이전트 설계';
const ENGINE = '갈피 AI 엔진 설계';
const HOME = '홈 갈피 줄 연결 설계';
const SHELF = '내 서고 화면 설계';
const READY = '소개 준비 연결 설계';
const IA = '서비스 구성·위계 설계';
const RULES = 'AGENTS.md';

/** 갈피 대화방 시안 하나를 연다 */
const talk = (preview, expect) => ({ open: `/galpi/chat?preview=${preview}`, fixed: true, expect });
const chat = (key, expect) => ({ setup: after(scenario(key)), go: '/galpi/chat', fixed: true, expect });

export default {
  lead: '앱을 열면 홈입니다. 갈피와 대화하면 갈피가 나를 알아 가고, 준비가 되면 소개를 기다립니다. 다른 사용자를 둘러보는 자리는 없습니다.',
  flow: ['첫 홈', '갈피와 첫 만남', '알아 가는 대화', '만날 지역 확인', '첫 소개 준비 끝'],
  screens: [
    {
      id: 'home', title: '홈', path: '홈',
      about: '위에는 내 프로필과 배너, 아래에는 대화·친구·소식 칩이 있습니다. 상점과 설정은 오른쪽 위에 있습니다.',
      rules: [
        { text: '친구에는 갈피와 지금 연결된 상대만 보입니다. 연결이 끝나면 사라집니다.', status: 'done', from: `${RULES} 16` },
        { text: '검색, 추천 목록, 둘러보기는 없습니다.', status: 'done', from: `${RULES} 하드룰 1` },
        { text: '대화는 최근 순서로 놓입니다. 끝난 대화는 "지난 대화"로 따로 모입니다.', status: 'done', from: '결정 2026-11-07' },
        { text: '로그인한 계정에서는 소식 칩을 숨깁니다. 소식에 있는 글이 아직 예시이기 때문입니다.', status: 'done', from: `${HOME} (운영자 12-20)` },
        { text: '배너는 출시 앱에서 첫 장만 나옵니다. 사진에 보이는 세 장은 검토용입니다.', status: 'done', from: '코드 확인' },
        { text: '친구 칩의 "새 친구" 숫자가 앱을 껐다 켤 때마다 다시 나타납니다. 이미 본 친구인지 휴대폰에 남기지 않습니다.', status: 'fix', from: 'BACKLOG 11과 코드 확인' },
      ],
      states: [
        { id: 'first', name: '첫 홈', shot: { setup: after(scenario('firstRun'), () => window.app.get().startFirstRun()), go: '/friends', fixed: true, expect: '갈피에게 답장하기' },
          note: '가입을 마치고 처음 들어온 모습입니다. 갈피가 먼저 인사해 두었고, 답하면 대화방이 열립니다.' },
        { id: 'confirm', name: '확인할 내용이 있을 때', shot: { setup: after(scenario('meetingAreaCheck')), go: '/friends', fixed: true, expect: '소개 전에 확인할 내용이 있어요' },
          note: '갈피 줄에 할 일 하나만 적습니다. 누르면 그 메시지로 바로 갑니다.' },
        { id: 'chats', name: '대화', shot: { setup: after(scenario('connected')), go: '/friends', fixed: true, expect: '대화' },
          note: '갈피와 연결된 상대가 한 목록에 있습니다.',
          rules: [{ text: '안 읽은 개수는 나에게만 보입니다. 상대에게 읽음 표시나 접속 중 표시는 가지 않습니다.', status: 'done', from: `${RULES} 하드룰 6` }] },
        { id: 'friends', name: '친구', shot: { setup: after(scenario('connected')), go: '/friends', fixed: true, tap: ['친구'] },
          note: '연결된 상대를 누르면 그 사람이 소개 편지에 공개한 프로필이 열립니다.' },
        { id: 'news', name: '소식', shot: { setup: after(scenario('waiting')), go: '/friends', tap: ['소식'], expect: '한 줄 질문' },
          note: '한 줄 질문과 하루 한 장 취향 카드입니다. 로그인한 계정에는 아직 보이지 않습니다.',
          rules: [{ text: '취향 카드는 둘 중 하나를 고릅니다. 사람이 아니라 장면을 고릅니다.', status: 'demo', from: `${IA} 7` }] },
      ],
    },
    {
      id: 'galpi-chat', title: '갈피 대화방', path: '홈 › 갈피',
      about: '갈피와 이야기하는 방입니다. 편지, 만날 지역 확인, 만난 뒤 이야기도 모두 여기로 옵니다.',
      rules: [
        { text: '맨 위에 늘 "갈피는 AI예요"를 적습니다. 대화 원문은 상대에게 보이지 않는다는 말도 함께 적습니다.', status: 'done', from: `${ENGINE} 8` },
        { text: '본인인증과 민감정보 동의를 마쳐야 대화할 수 있습니다.', status: 'done', from: `${ENGINE} 9` },
        { text: '한 번에 {galpi.maxUserMessageLength}자까지 보낼 수 있습니다. 더 길면 보내지지 않는데, 앱이 까닭을 알려 주지는 않습니다.', status: 'fix', from: '코드 확인(서버에만 글자 수 제한이 있음)' },
        { text: '무료 사용자가 먼저 거는 대화는 하루 몇 번까지로 합니다. 갈피가 꺼낸 이야기에 답하는 것은 세지 않습니다.', status: 'todo', when: '실제 비용을 재어 횟수를 정한 뒤', from: `${TALK} 9` },
        { text: '소개가 열리기 전 모이는 동안에는 누구나 횟수 없이 대화합니다. 구독 이야기도 꺼내지 않습니다.', status: 'done', from: `${TALK} 9, ${V2} 8` },
        { text: '갈피의 표정 그림이 방의 갈피와 다릅니다. 옷이 옛날 옷이고, 크림색 네모 배경이 그대로 보입니다.', status: 'fix', on: ['home', 'galpi-room'], when: '새로 그리는 비용은 승인이 필요합니다', from: 'BACKLOG 8과 화면 확인' },
      ],
      says: [
        ['첫 만남 1', 'firstMeeting.0'], ['첫 만남 2', 'firstMeeting.1'], ['첫 만남 3', 'firstMeeting.2'],
        ['답을 만들지 못했을 때', 'fallback'],
        ['말을 놓자고 할 때', 'speechOffer'], ['놓기로 했을 때', 'speechAck.casual'], ['그대로 두기로 했을 때', 'speechAck.keep'],
        ['흡연을 물을 때', 'practicalAsk.smoking'], ['결혼 의향을 물을 때', 'practicalAsk.marriage_intent'], ['아이를 물을 때', 'practicalAsk.children_intent'], ['답을 받았을 때', 'practicalAck'],
        ['만날 지역을 물을 때', 'meetingAreaAsk'], ['소개 준비가 끝났을 때(모이는 동안)', 'introReadyGathering'],
        ['오늘 횟수가 찼을 때', 'dailyLimitClose'], ['하루 횟수를 처음 알릴 때', 'dailyLimitAnnounce'], ['횟수가 찬 뒤 구독 이야기', 'limitPitch'],
        ['위험하다는 말을 들었을 때', 'crisis.danger'], ['스스로를 해칠 수 있다는 말을 들었을 때', 'crisis.selfHarm'],
      ],
      states: [
        { id: 'first', name: '첫 만남', shot: chat('firstRun', '안녕하세요'),
          note: '인사, 약속, 첫 질문 하나로 시작합니다. 첫 질문에는 건너뛰기를 두지 않습니다.' },
        { id: 'writing', name: '갈피가 쓰는 중', shot: talk('galpi-writing', '갈피가 적고 있어요'),
          note: '"입력 중"이라고 하지 않습니다. 태엽이 돌고 "갈피가 적고 있어요"라고 보입니다.',
          rules: [
            { text: '보통은 몇 초 뒤에 답합니다. 밤 {galpi.agent.lateNight.startHour}시부터 아침 {galpi.agent.lateNight.endHour}시 사이거나 그날 대화가 길어지면 몇 분 걸립니다.', status: 'done', from: `${TALK} 7` },
            { text: '답하는 속도는 누구에게나 같습니다. 구독해도 빨라지지 않고, 오랜만에 와도 느려지지 않습니다.', status: 'done', from: `${TALK} 7.1` },
            { text: '답이 몇 분 늦을 때는 휴대폰 알림으로 알립니다. 앱이 알림을 받을 기기를 등록하지 않아 아직 가지 않습니다.', status: 'todo', from: '코드 확인' },
          ] },
        { id: 'choice', name: '골라서 답하기', shot: talk('galpi-choice', '직접 말할래요'),
          note: '고른 말이 내 말로 들어갑니다. 마지막에는 늘 "직접 말할래요"가 있습니다.',
          rules: [{ text: '답하기 싫은 질문은 "다른 얘기 할래요"로 넘깁니다. 고르는 버튼이 없는 질문에 붙습니다.', status: 'done', from: `${TALK} 8` }] },
        { id: 'speech', name: '말 놓기', shot: talk('galpi-speech', '우리 이제 말 편하게 할까요?'),
          note: '서로 조금 알게 된 뒤에 한 번만 묻습니다.' },
        { id: 'area', name: '만날 지역 확인', shot: chat('meetingAreaCheck', '서울 마포구'),
          note: '대화에서 들은 지역을 보여 주고 확인받습니다. 그 자리에서 고칠 수 있습니다.',
          rules: [
            { text: '확인하지 않으면 소개를 시작하지 않습니다. 다른 이야기를 해도 이 카드는 남아 있습니다.', status: 'done', from: READY },
          ] },
        { id: 'ready', name: '첫 소개 준비 끝', shot: chat('firstIntroReady', '첫 소개 준비가 끝났어요'),
          note: '따로 요청하지 않아도 이때부터 첫 편지를 기다립니다. 새 편지 알림도 여기서 켤 수 있습니다.',
          rules: [{ text: '휴대폰 알림 허락은 "새 편지 알림 받기"를 누를 때만 묻습니다.', status: 'done', from: '결정 2026-11-08' }] },
        { id: 'gathering', name: '소개가 열리기 전', shot: chat('gathering', '소개가 열리기까지'),
          note: '사람이 모이는 동안 얼마나 왔는지를 비율로 보여 줍니다. 사진 속 "모의 +12%"는 검토용 버튼입니다.',
          rules: [
            { text: '비율은 운영자가 넣고, 100%가 되면 소개가 열립니다.', status: 'demo', from: `${V2} 8 (운영자 12-05)` },
            { text: '로그인한 계정의 앱은 소개가 이미 열린 것으로 압니다. 그래서 진행 비율이 안 보이고 체험 안내가 나옵니다. 정한 것과 반대라 고쳐야 합니다.', status: 'fix', on: ['gathering', 'membership'], from: '코드 확인' },
          ] },
        { id: 'trial-offer', name: '체험 알림', shot: { setup: after(scenario('waiting'), () => { const { app } = window; app.set({ galpiMessages: [...app.get().galpiMessages, { id: 'spec-trial', kind: 'subscriptionOffer', from: 'galpi', offer: 'trial', at: new Date().toISOString() }] }); }), go: '/galpi/chat', fixed: true, expect: '체험 시작하기' },
          note: '편지가 왔는데 체험을 아직 쓰지 않았으면 한 번 알립니다.',
          rules: [{ text: '"괜찮아요"를 누르면 {membership.pitchRestDays.later}일, "한동안 묻지 않기"를 누르면 {membership.pitchRestDays.mute}일 동안 다시 권하지 않습니다.', status: 'demo', when: '결제 작업 때', from: `${V2} 5.2` }] },
        { id: 'trial-ended', name: '체험이 끝난 뒤', shot: chat('trialEnded', '무료 체험이 끝났어요'),
          note: '소개는 그대로 받을 수 있다고 먼저 알립니다. 저절로 결제되지 않습니다.' },
        { id: 'reply-only', name: '오늘은 답만', shot: talk('galpi-reply-only', '오늘은 갈피가 꺼낸 이야기에 답할 수 있어요'),
          note: '무료 하루 횟수를 다 쓴 뒤 갈피가 말을 걸어 온 모습입니다. 횟수를 정하기 전에는 나타나지 않습니다.' },
        { id: 'closed', name: '오늘은 닫힘', shot: talk('galpi-pitch', '내일 다시 말을 걸 수 있어요'),
          note: '이야기 도중에 끊지 않습니다. 갈피가 맺은 다음 입력창이 닫히고 언제 다시 열리는지만 적습니다.' },
        { id: 'news-ask', name: '소식 질문을 물을 때', shot: chat('newsAsk', '갈피'),
          note: '답하면 소식에도 익명으로 올릴지 묻습니다. 소식에 쓴 답을 갈피도 읽어도 되는지도 여기서 처음 묻습니다.',
          rules: [{ text: '갈피가 소식 질문을 언제 물을지와 실제로 올리는 일은 서버에 없습니다.', status: 'demo', from: 'BACKLOG 12' }] },
        { id: 'failed', name: '보내지 못했을 때', shot: talk('first-reply-failed', '다시 보내기'),
          note: '쓴 말은 사라지지 않습니다. 다시 보내도 한 번만 남습니다.' },
      ],
    },
    {
      id: 'galpi-theme', title: '대화방 설정', path: '갈피 대화방 › 설정',
      about: '말풍선과 바탕의 색을 고릅니다. 이 기기의 모든 대화방에 똑같이 적용됩니다.',
      rules: [{ text: '모든 테마는 무료입니다. 기기를 바꾸면 다시 골라야 합니다.', status: 'done', from: `${IA} 10.6` }],
      states: [{ id: 'themes', name: '테마 고르기', shot: { setup: after(scenario('waiting')), go: '/galpi/chat-settings', expect: '대화방 테마' }, note: '고르는 즉시 바뀝니다.' }],
    },
    {
      id: 'galpi-room', title: '갈피의 방', path: '갈피 사진을 누르면',
      about: '갈피의 프로필이자 방입니다. 책장을 누르면 내 서고가 열립니다.',
      rules: [
        { text: '저녁 7시부터 아침 6시까지는 밤 장면입니다. 화면 틀은 그대로고 방 안만 바뀝니다.', status: 'done', from: `${IA} 3.6` },
        { text: '이야기가 두 문장 넘게 담긴 장마다 책이 한 권 꽂힙니다. 숫자나 달성률은 보이지 않습니다.', status: 'done', from: SHELF },
        { text: '태엽은 갈피에게 건네는 인사입니다. 감지 않아도 달라지는 것이 없다고 화면에 적습니다.', status: 'done', from: `${RULES} 하드룰 6` },
        { text: '방 꾸미기는 자리만 있습니다. 누르면 갈피가 "곧 열려요"라고 답합니다.', status: 'ask', from: `${IA} 3.9` },
      ],
      states: [
        { id: 'night', name: '밤의 방', shot: { setup: after(scenario('waiting')), go: '/galpi/room', fixed: true, expect: '태엽 감기' }, note: '낮에는 같은 방이 밝게 보입니다.' },
        { id: 'wind', name: '태엽을 감았을 때', shot: { setup: after(scenario('waiting')), go: '/galpi/room', fixed: true, tap: ['태엽 감기'], expect: '아, 따뜻하다' }, note: '세 가지 반응이 돌아가며 나옵니다.' },
        { id: 'decorate', name: '방 꾸미기', shot: { setup: after(scenario('waiting')), go: '/galpi/room', fixed: true, tap: ['방 꾸미기'], expect: '곧 열려요' }, note: '언제 여는지는 정해지지 않았습니다.' },
      ],
    },
    {
      id: 'story', title: '내 서고', path: '갈피의 방 › 책장',
      about: '갈피가 대화에서 기억해 둔 것을 본인이 읽고 뺄 수 있는 곳입니다. 다른 사람에게는 보이지 않습니다.',
      rules: [
        { text: '요즘의 나, 사람들, 바라는 관계로 나뉩니다. 만남을 다녀오면 만난 뒤 이야기 장이 더해집니다.', status: 'done', from: `${ENGINE} 3.3` },
        { text: '갈피가 짐작한 취향과 다음에 꺼낼 이야기는 본인에게도 보이지 않습니다.', status: 'done', from: `${ENGINE} 3.3` },
        { text: '문장을 직접 고치는 버튼은 없습니다. 갈피에게 틀렸다고 말하거나 뺍니다.', status: 'done', from: SHELF },
      ],
      states: [
        { id: 'filled', name: '담긴 뒤', shot: { open: '/story?preview=story-filled', expect: '요즘의 나' }, note: '갈피가 짧은 문장으로 정리해 둡니다.' },
        { id: 'empty', name: '비었을 때', shot: { open: '/story?preview=story-empty', fixed: true, expect: '아직 담긴 이야기가 없어요' }, note: '언제까지 채우라고 하지 않습니다.' },
        { id: 'remove', name: '빼기 확인', shot: { open: '/story?preview=story-remove', fixed: true, expect: '이 기억을 뺄까요?' },
          note: '되돌릴 수 없어서 한 번 더 묻습니다.',
          rules: [{ text: '빼면 그 이야기가 나온 내 대화도 함께 지웁니다. 그 대화에서만 나온 다른 기억도 함께 빠집니다.', status: 'done', from: `${ENGINE} 3.6` }] },
      ],
    },
    {
      id: 'news', title: '한 줄 질문', path: '홈 › 소식 › 질문',
      about: '질문 하나에 익명으로 한 줄씩 답합니다. 누가 썼는지로 이어지는 길은 없습니다.',
      rules: [
        { text: '남의 글에는 성별만 보입니다. 이름, 나이대, 프로필은 보이지 않습니다.', status: 'demo', from: `${V2} 7` },
        { text: '내가 답하지 않아도 남의 답을 볼 수 있습니다.', status: 'demo', from: `${V2} 7` },
        { text: '댓글은 한 단계까지입니다. 댓글에 다시 댓글을 달 수 없습니다.', status: 'demo', from: `${V2} 7` },
        { text: '반응은 여러 가지 중에 고르고, 표현마다 숫자가 보입니다. 사람을 평가하는 표현은 없습니다.', status: 'demo', from: `${V2} 7` },
        { text: '글과 반응은 서버에 저장되지 않습니다.', status: 'todo', from: 'BACKLOG 12' },
      ],
      states: [
        { id: 'read', name: '답 읽기', shot: { setup: after(scenario('waiting')), go: '/news/weekend-together', expect: '한 줄 답변' }, note: '쓰는 칸 아래에 갈피도 읽는지 적습니다.' },
        { id: 'mine', name: '내 답', shot: { setup: after(scenario('waiting'), () => window.app.get().saveQuestionAnswer('weekend-together', '늦잠 자고 일어나서 동네 빵집까지 걸어가고 싶어요.', 'post')), go: '/news/weekend-together', expect: '내 답변' },
          note: '내 답은 맨 위에 놓입니다. 언제든 고치거나 지울 수 있습니다.' },
        { id: 'comments', name: '댓글', shot: { setup: after(scenario('waiting')), go: '/news/meet-again', tap: ['댓글 2'] }, note: '답변과 댓글마다 신고할 수 있습니다.' },
      ],
    },
    {
      id: 'notifications', title: '알림 설정', path: '설정 › 알림 설정',
      about: '편지, 사람과의 대화, 광고 알림을 따로 켜고 끕니다.',
      rules: [
        { text: '새 편지 알림과 광고 수신은 따로입니다. 광고를 거절해도 편지 알림은 켤 수 있습니다.', status: 'done', from: '결정 2026-11-08' },
        { text: '편지와 대화 알림은 이 화면에서 꺼도 서버가 모릅니다. 알림을 실제로 보내기 시작하면 끈 사람에게도 갑니다.', status: 'fix', from: '코드 확인' },
        { text: '갈피가 먼저 거는 말의 알림을 끄는 자리가 없습니다.', status: 'todo', from: '코드 확인' },
        { text: '광고 수신 동의를 여기서 바꿔도 서버의 동의 기록은 바뀌지 않습니다.', status: 'fix', on: ['consent'], from: '코드 확인' },
      ],
      states: [
        { id: 'default', name: '처음 모습', shot: { setup: after(scenario('waiting')), go: '/me/notifications', fixed: true, expect: '새 편지 알림' }, note: '새 편지 알림은 휴대폰이 허락해야 켜집니다.' },
      ],
    },
  ],
  policy: [
    { title: '갈피가 말하는 방식', rules: [
      { text: '존댓말과 편한 말을 섞어 씁니다. 사용자가 좋다고 하면 말을 놓습니다.', status: 'done', from: `${ENGINE} 5.2` },
      { text: '같은 이야기를 이어서 묻는 것은 {galpi.agent.maxFollowUps}번까지, 첫날은 {galpi.agent.firstDayMaxFollowUps}번입니다. {galpi.agent.questionStreakForReact}번 이어서 물었으면 다음에는 묻지 않고 듣습니다.', status: 'done', from: `${TALK} 4.2` },
      { text: '민감한 이야기는 갈피가 먼저 묻지 않습니다. 사용자가 꺼내면 듣되 파고들지 않습니다.', status: 'done', from: `${RULES} 10.2b` },
      { text: '위험한 신호가 보이면 갈피 말투를 거두고 112나 109를 안내합니다.', status: 'done', from: `${ENGINE} 8` },
      { text: '운명, 완벽, 보장 같은 말은 쓰지 않습니다.', status: 'done', from: `${RULES} 16` },
    ] },
    { title: '갈피가 먼저 말을 거는 때', rules: [
      { text: '하루 {galpi.proactiveMessagesPerDay}번까지입니다. 그 사람이 주로 대화하던 시간에 겁니다.', status: 'done', from: `${ENGINE} 7` },
      { text: '밤 {galpi.quietHours.startHour}시부터 아침 {galpi.quietHours.endHour}시까지는 걸지 않습니다.', status: 'done', from: `${ENGINE} 7` },
      { text: '답이 없는 말이 {galpi.maxUnansweredProactive}번 이어지면 사용자가 돌아올 때까지 멈춥니다.', status: 'done', from: `${ENGINE} 7` },
      { text: '방금 이야기했으면 {galpi.quietAfterUserMessageHours}시간, 위험 신호를 안내한 뒤에는 {galpi.quietAfterSafetyHours}시간 쉽니다.', status: 'done', from: `${ENGINE} 7` },
      { text: '"기다리고 있어요", "왜 안 와요" 같은 말은 보내기 전에 걸러 냅니다.', status: 'done', from: `${RULES} 하드룰 6` },
      { text: '구독 이야기는 무료 사용자에게 {galpi.agent.pitchIntervalDays}일에 한 번까지 꺼냅니다. 넘겨지거나 답을 못 받은 뒤 {membership.hardMomentRestDays}일은 쉽니다.', status: 'todo', when: '결제 작업 때', from: `${TALK} 12` },
      { text: '잠긴 화면에는 "갈피"라는 제목과 갈피의 말만 뜹니다. 소개팅이라는 말은 넣지 않습니다. 실제 알림은 앱이 기기를 등록해야 갑니다.', status: 'todo', from: `${ENGINE} 7` },
    ] },
    { title: '갈피가 기억하는 것', rules: [
      { text: '대화가 {galpi.ingest.idleMinutes}분쯤 멈추면 갈피가 짧은 문장으로 정리합니다.', status: 'done', from: `${ENGINE} 3.5` },
      { text: '연락처는 지우고 건강, 정치, 성생활 같은 이야기는 가린 다음 저장합니다.', status: 'done', from: `${RULES} 10.2b` },
      { text: 'AI 회사에는 본인 이름과 연락처를 뺀 대화를 보냅니다.', status: 'done', from: `${RULES} 10.2c` },
      { text: '대화에 나온 친구 이름 같은 다른 사람의 이름은 아직 걸러지지 않습니다.', status: 'todo', from: 'BACKLOG 10' },
      { text: '학교, 연봉, 집, 회사는 편지에 적어도 되는지 갈피가 하나씩 묻습니다. 싫다고 하면 서고에만 둡니다.', status: 'done', from: `${RULES} 하드룰 2` },
      { text: '대화 원문은 탈퇴할 때까지 둡니다. 그 전에는 본인이 뺀 것만 지웁니다.', status: 'done', from: `${ENGINE} 3.7` },
    ] },
    { title: '익명 소식', rules: [
      { text: '사람은 진열하지 않습니다. 글만 있고 글쓴이로 이어지지 않습니다.', status: 'demo', from: `${V2} 7` },
      { text: '소식에 쓴 답을 갈피가 읽을지는 본인이 고릅니다. 처음에는 켜져 있습니다.', status: 'demo', from: `${V2} 7` },
      { text: '올린 글을 미리 검사하거나 신고된 글을 가리는 일은 아직 없습니다.', status: 'todo', when: '소식을 서버에 이을 때', from: '코드 확인' },
    ] },
    { title: '갈피와의 관계', rules: [
      { text: '좋은 일에는 반응하지만, 안 한다고 벌하지 않습니다. 갈피는 시무룩해지거나 사라지지 않습니다.', status: 'done', from: `${RULES} 하드룰 6` },
      { text: '자주 들어온다고 소개가 좋아지지 않고, 안 들어온다고 늦어지지 않습니다.', status: 'done', from: `${RULES} 하드룰 6` },
      { text: '출석, 연속 기록, 남은 횟수 게이지는 없습니다.', status: 'done', from: `${IA} 3.9` },
      { text: '갈피는 연인 역할을 하지 않고, 졸라도 소개를 만들어 주지 않습니다.', status: 'done', from: `${ENGINE} 8` },
    ] },
  ],
  asks: [
    { no: 12, first: true, q: '소식을 출시 때 넣을까요?', screen: 'news', on: ['home', 'my-settings'], state: 'read',
      now: '로그인한 사람에게는 소식 칩을 숨겼습니다. 그런데 설정의 "소식에 쓴 답을 갈피도 읽어요" 스위치는 그대로 보입니다. 넣으려면 글 저장, 글 검사, 신고된 글 가리기를 새로 만들어야 합니다.',
      options: ['출시 뒤로 미루고 설정의 스위치도 숨기기', '출시 전에 만들기'],
      pick: '출시 뒤로 미루기. 사람이 적을 때 답이 몇 개 없는 게시판은 오히려 비어 보입니다. 신고된 글을 살피는 일도 그만큼 늦출 수 있습니다.', from: 'BACKLOG 11·12, 컨셉 v2 7' },
    { no: 22, q: '방 꾸미기 버튼을 출시 때 보여 줄까요?', screen: 'galpi-room', state: 'decorate',
      now: '누르면 갈피가 "곧 열려요"라고 말합니다. 방 꾸미기는 출시 다음의 일이고 날짜가 없습니다.',
      options: ['만들 때까지 버튼 숨기기', '지금처럼 두기'],
      pick: '만들 때까지 버튼 숨기기. 지키지 못할 수 있는 약속을 첫인상에 두지 않는 편이 낫습니다.', from: '서비스 구성·위계 설계 3.9·3.10' },
    { no: 25, q: '갈피의 정해진 말을 이대로 확정할까요?', screen: 'galpi-chat', on: ['home'], state: 'first',
      now: '하루 횟수와 흡연·결혼·아이를 묻는 말은 12월 20일에 확인하셨습니다. 첫 만남, 말 놓기, 위험 신호 안내, 보내지 못했을 때의 안내는 확인 전입니다. "갈피 대화방" 아래에 모아 두었습니다.',
      options: ['이대로 확정', '고칠 말을 알려 주기'],
      pick: '읽어 보고 걸리는 말만 고치기. 위험 신호 안내의 전화번호는 출시 직전에 한 번 더 확인합니다.', from: 'BACKLOG 10' },
    { no: 29, first: true, q: '무료 사용자가 하루에 몇 번까지 먼저 말을 걸 수 있게 할까요?', screen: 'galpi-chat', state: 'closed', on: ['membership', 'gathering'],
      now: '횟수를 정하지 않아 제한이 없습니다. 다 쓴 뒤의 화면과 말은 만들어 두었습니다. 사람이 모이는 동안 쓸 하루 상한도 함께 정해야 합니다.',
      options: ['실제 AI 비용을 재고 정하기', '비용을 재기 전에 임시 횟수로 시작하기'],
      pick: '비용을 재고 정하기. 비용을 모르고 정하면 나중에 줄여야 할 수 있고, 줄이는 것은 사용자에게 손해로 느껴집니다. 비용을 재는 일을 승인해 주시면 횟수 안을 들고 오겠습니다.', from: '갈피 대화 에이전트 설계 9, 컨셉 v2 8' },
    { no: 31, first: true, q: '갈피의 기억을 빼면 따로 적어 둔 값도 지울까요?', screen: 'story', state: 'remove',
      now: '서고에서 문장을 빼면 그 문장과 근거가 된 말은 지워집니다. 갈피가 같은 말에서 뽑아 둔 회사, 연봉, 흡연 같은 값은 남아서 짝을 찾을 때 계속 쓰입니다.',
      options: ['갈피가 들은 값도 함께 지우기', '남겨 두고 프로필에서 지우라고 안내하기'],
      pick: '함께 지우기. 뺐다고 생각한 말이 계속 쓰이면 갈피를 믿기 어렵습니다. 프로필에 본인이 직접 적은 값은 그대로 둡니다.', from: 'BACKLOG 10과 코드 확인' },
    { no: 36, q: '갈피의 방에 놓이는 첫 편지 기념품을 언제 줄까요?', screen: 'galpi-room', state: 'night', on: ['letter'],
      now: '기념품은 첫 편지, 첫 연결, 첫 만남에 하나씩 놓기로 했습니다. 그런데 첫 편지 기념품은 편지를 받았을 때가 아니라 수락했을 때 놓입니다. 넘긴 사람은 받지 못해, 수락에 상을 주는 셈입니다. 서버에는 기념품을 남기는 일이 아직 없습니다.',
      options: ['편지를 받으면 주기', '지금처럼 수락하면 주기'],
      pick: '편지를 받으면 주기. 넘기는 것도 좋은 답이라서, 어느 쪽을 골라도 같아야 합니다.', from: '서비스 구성·위계 설계 3.7, BACKLOG 8, 코드 확인' },
  ],
};
