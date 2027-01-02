/** 대화와 약속 — 화면·상태·규칙·정할 것. 쓰는 법은 letters.mjs 의 머리말과 같다. */
import { after } from '../../scripts/spec/shot.mjs';

const V2 = '컨셉 v2';
const TALK = '사람과의 대화 설계';
const MEET = '약속과 만남 설계';
const WAIT = '무시·노쇼·기다림 설계';
const RULES = 'AGENTS.md';

const ROOM = '/chat/preview-connection-1';
const WALK = `/chat/appointment/preview-connection-1?proposalId=weekend-walk`;
/** 앱에 이미 있는 예시 주소로 바로 연다 */
const preview = (name, extra) => ({ open: `${ROOM}?preview=${name}`, ...extra });

/** 서로 수락한 두 사람의 대화방. app.room 은 대화방을, app.say 는 말을 고친다 */
const room = () => {
  const { app } = window;
  app.get().loadScenario('waiting');
  app.set(app.find('mock/scenarios.ts').firstPagePreview('지은', new Date()));
  app.hoursAgo = h => new Date(Date.now() - h * 3_600_000).toISOString();
  app.room = patch => app.set({ connections: app.get().connections.map(c => ({ ...c, celebrated: true, ...patch })) });
  app.say = messages => app.room({ connectedAt: app.hoursAgo(6), messages });
};
const talking = () => window.app.say([
  { id: 'm1', from: 'me', at: window.app.hoursAgo(3), text: '안녕하세요, 도윤 님! 요즘 자주 걷는 길이 있으세요?' },
  { id: 'm2', from: 'them', at: window.app.hoursAgo(2.5), text: '반가워요. 저는 퇴근하고 경의선숲길을 자주 걸어요.' },
]);
/** 만날 약속을 주고받은 대화방 */
const offered = () => { const { app } = window; app.get().loadScenario('waiting'); app.set(app.find('mock/scenarios.ts').receivedPlacePreview(new Date())); };
const accepted = () => window.app.get().acceptMeeting('preview-connection-1', 'weekend-walk');
/** 성립한 뒤 이틀 넘게 조용한 대화(c1)와 상대가 정중히 끝낸 대화(c2) */
const quiet = () => window.app.get().loadScenario('quietChat');
/** 어제 만난 두 사람 */
const met = () => {
  const { app } = window;
  app.get().loadScenario('meetingAndLetter');
  app.set({ letters: app.get().letters.filter(l => l.id === 'L-met'), galpiMessages: app.get().galpiMessages.filter(m => m.kind === 'text') });
};
/** 로그인한 계정의 갈피가 만난 다음 날 묻는 말. app.answered 는 고른 답과 갈피의 다음 말을 잇는다 */
const asked = () => {
  const { app } = window;
  const { MEETING_COPY } = app.find('introduction/appointments.js');
  const at = new Date(Date.now() - 60_000).toISOString();
  const question = { id: 'ask', kind: 'text', from: 'galpi', at, text: MEETING_COPY.askYesterday, quickReply: {
    type: 'meeting_attendance', answeredKey: null, appointmentId: 'visit', until: new Date(Date.now() + 86_400_000).toISOString(),
    options: ['met', 'postponed', 'notMet', 'noShow', 'declined'].map(key => ({ key, label: MEETING_COPY.attendanceLabels[key] })),
  } };
  // 다음 소개 받기 줄과 예시 계정의 질문 카드는 로그인한 계정에 없다
  app.set({ interview: { ...app.get().interview, completed: false }, galpiMessages: [question],
    meetings: app.get().meetings.map(m => ({ ...m, reviewAppointmentId: 'visit' })) });
  app.answered = key => app.set({
    meetings: app.get().meetings.map(m => ({ ...m, attendance: key })),
    galpiMessages: [{ ...question, quickReply: { ...question.quickReply, answeredKey: key } },
      { id: 'mine', kind: 'text', from: 'me', at, text: MEETING_COPY.attendanceLabels[key] },
      { id: 'ack', kind: 'text', from: 'galpi', at, text: MEETING_COPY.ack[key] }],
  });
};

export default {
  lead: '서로 수락하면 두 사람만의 대화방이 열립니다. 갈피는 읽지 않습니다. 대화방에서 만날 약속을 정하고, 만난 다음 날 갈피가 따로 어땠는지 묻습니다.',
  flow: ['서로 수락', '첫인사', '첫 답장', '약속 정하기', '만남', '다음 날 갈피의 질문'],
  screens: [
    {
      id: 'room', title: '사람과의 대화방', path: '홈 › 대화 › 상대',
      about: '서로 수락한 두 사람만 쓰는 방입니다. 첫 장에는 갈피가 쓴 소개 편지가 있고, 그 아래로 대화가 이어집니다.',
      rules: [
        { text: '갈피는 이 대화를 읽지 않고, AI에도 보내지 않습니다.', status: 'done', from: `${TALK} 7` },
        { text: '읽음 표시, 접속 상태, 답장 재촉은 없습니다. 안 읽은 개수는 나에게만 보입니다.', status: 'done', from: `${RULES} 하드룰 6` },
        { text: '대화방을 열어 두면 몇 초마다 새 메시지를 가져옵니다.', status: 'done', from: `${TALK} 9` },
        { text: '새 메시지 알림에는 이름도 내용도 넣지 않습니다. 지금은 앱이 휴대폰을 알림 받을 곳으로 등록하지 않아 알림이 오지 않습니다.', status: 'todo', when: '알림을 실제로 잇는 작업 때', from: `${TALK} 7, BACKLOG 10·13` },
        { text: '사진·파일 보내기와 음성통화는 없습니다.', status: 'todo', when: '아직 정하지 않음', from: `${TALK} 3` },
        { text: '밤 12시에 걸린 기한이 "오전 12시까지"로 보입니다. 낮인지 밤인지 헷갈리니 "밤 12시"나 "0시"로 바꿔야 합니다.', status: 'fix', on: ['letter', 'letter-arrival', 'no-show-notice'], from: '코드 확인(기한을 적는 곳)' },
      ],
      states: [
        { id: 'first-page', name: '첫 장', shot: { setup: after(room), go: ROOM, expect: '두 분만의 대화예요. 갈피는 읽지 않아요.' },
          note: '막 이어진 직후입니다. 첫인사 기한이 함께 보입니다.',
          rules: [
            { text: '서로 수락하고 {credit.firstGreetingHours}시간 안에 둘 중 누구든 먼저 인사합니다. 누가 먼저인지는 정하지 않습니다.', status: 'done', from: `${V2} 3.3` },
            { text: '약속 카드만 보낸 것은 첫인사로 세지 않습니다. 글로 말해야 합니다.', status: 'done', from: `${MEET} 6` },
            { text: '갈피는 두 사람의 방에 끼어들어 말을 붙여 주지 않습니다.', status: 'done', from: `${V2} 4.2` },
          ] },
        { id: 'reply-due', name: '첫 답장 기다림', shot: { setup: after(room, () => window.app.say([
          { id: 'm1', from: 'them', at: window.app.hoursAgo(5), text: '안녕하세요, 지은 님! 편지에서 산책 이야기를 읽고 반가웠어요.' }])), go: ROOM, fixed: true, expect: '첫 답장 ·' },
          note: '상대가 먼저 인사했고 내가 답할 차례입니다.',
          rules: [
            { text: '첫 메시지를 받고 {credit.firstReplyHours}시간 안에 답하면 대화가 이뤄진 것으로 봅니다.', status: 'done', from: `${V2} 3.4` },
            { text: '남은 기한은 답할 사람에게만 보입니다. 기다리는 쪽에는 보이지 않습니다.', status: 'done', from: '코드 확인(대화방의 기한 안내)' },
          ] },
        { id: 'talking', name: '대화 중', shot: { setup: after(room, talking), go: ROOM, fixed: true, expect: '경의선숲길' },
          note: '첫 답장이 오간 뒤에는 기한이 없습니다. 대화방은 저절로 닫히지 않습니다.',
          rules: [{ text: '한 번에 {conversation.messageMaxChars}자까지 보냅니다.', status: 'done', from: `${TALK} 7` }] },
        { id: 'menu', name: '메뉴', shot: { setup: after(room, talking, () => { setTimeout(() => document.querySelector('[aria-label="메뉴"]').click(), 600); }), go: ROOM, fixed: true, expect: '정중히 끝내기' },
          note: '약속 보내기, 대화방 테마 설정, 정중히 끝내기, 신고, 차단이 여기 있습니다. 연락처를 주고받는 메뉴는 없습니다.',
          rules: [
            { text: '신고해도 대화가 끝나지는 않습니다. 끝내기와 차단은 따로 합니다.', status: 'done', from: `${TALK} 11` },
            { text: '차단하면 두 사람 모두 이 대화를 더 볼 수 없고, 앞으로의 약속도 취소됩니다.', status: 'done', from: `${TALK} 7` },
          ] },
        { id: 'masked', name: '연락처를 적었을 때', shot: { setup: after(room, talking, () => window.app.say([...window.app.get().connections[0].messages,
          { id: 'm3', from: 'me', at: window.app.hoursAgo(1), text: '그날은 이 번호로 연락 주세요. [연락처]' }])), go: ROOM, fixed: true, expect: '[연락처]' },
          note: '로그인한 계정에서 전화번호를 적어 보낸 뒤의 모습입니다. 예시 계정에서는 가리지 않습니다.',
          rules: [
            { text: '글에 적은 전화번호와 이메일은 저장할 때 가립니다. 보낸 사람도 가려진 글을 봅니다.', status: 'done', from: `${TALK} 7` },
            { text: '왜 가려졌는지 알려 주는 말이 없고, 두 사람이 원해도 번호를 나눌 길이 없습니다.', status: 'ask', from: `${RULES} 하드룰 5와 코드 확인` },
            { text: '메신저 아이디처럼 번호가 아닌 것은 가려지지 않습니다.', status: 'done', from: '코드 확인(가리는 규칙은 번호와 이메일만)' },
          ] },
        { id: 'failed', name: '보내기 실패', shot: { setup: after(room, talking, () => window.app.say([...window.app.get().connections[0].messages,
          { id: 'm3', from: 'me', at: window.app.hoursAgo(0), text: '저도 그 길 좋아해요. 어느 쪽 입구로 들어가세요?', failed: true, clientId: 'c-3' }])), go: ROOM, fixed: true, expect: '전송 실패' },
          note: '쓴 글은 남아 있고, 눌러서 다시 보냅니다.',
          rules: [{ text: '여러 번 다시 보내도 상대에게는 한 통만 갑니다.', status: 'done', from: `${TALK} 7` }] },
        { id: 'late', name: '첫인사 기한이 지났을 때', shot: { setup: after(room, () => window.app.room({ connectedAt: window.app.hoursAgo(60) }), () => window.app.set({ serverRooms: true })), go: ROOM, fixed: true, expect: '첫인사 기한이 지났어요.' },
          note: '로그인한 계정의 모습입니다. 예시 계정에는 연결권 이야기가 이어집니다.',
          rules: [
            { text: '기한이 지나도 대화방은 열려 있고 이야기를 시작할 수 있습니다.', status: 'done', from: `${TALK} 4` },
            { text: '늦게 이야기를 시작해도 두 사람 모두 한 번 무시한 것으로 남고, "기한이 지났어요" 줄도 그대로 보입니다.', status: 'done', from: `${WAIT} 4.1과 코드 확인` },
            { text: '연결권을 돌려받거나 쓰는 것은 아직 계산하지 않습니다.', status: 'todo', when: '결제 작업 때', from: 'BACKLOG 13' },
          ] },
        { id: 'fade', name: '끝났는지 알려 주기', shot: { setup: after(quiet), go: '/chat/c1', fixed: true, expect: '대화가 끝난 것 같나요?' },
          note: '대화가 이뤄진 뒤, 내가 마지막으로 보낸 말에 답이 없을 때 나에게만 보입니다.',
          rules: [
            { text: '내 말 뒤로 {conduct.fadeNoticeDays}일 동안 답이 없으면 보입니다. 상대에게는 아무것도 보이지 않습니다.', status: 'done', from: `${V2} 4.2` },
            { text: '"끝난 것 같아요"를 누르면 두 사람 모두에게 대화가 끝나고, 상대는 한 번 무시한 것으로 셉니다. 상대에게는 "대화가 끝났어요"만 보입니다.', status: 'done', from: `${TALK} 11` },
            { text: '"더 기다릴게요"를 누르면 내가 다시 말을 건 뒤에야 또 묻습니다.', status: 'done', from: '코드 확인(끝났는지 알려 주기 카드)' },
          ] },
        { id: 'partner-ended', name: '상대가 정중히 끝냄', shot: { setup: after(quiet), go: '/chat/c2', fixed: true, expect: '연결이 끝났어요' },
          note: '갈피가 대신 전한 말이 아래에 남습니다. 첫 장의 편지는 닫힙니다.',
          rules: [
            { text: '갈피 대화방에도 같은 말이 한 줄 놓입니다. 알림에는 이름이 들어가지 않습니다.', status: 'done', from: `${TALK} 7` },
            { text: '상대가 정중히 끝내면 갈피 대화방에 남는 한 줄에 상대 이름이 들어 있습니다. 갈피가 다음 답을 쓸 때 이 이름이 가려지지 않고 AI로 넘어갑니다. 고쳐야 합니다.', status: 'fix', on: ['galpi-chat', 'room-end'], when: '출시 전', from: `${RULES} 10.2c와 코드 확인` },
          ] },
        { id: 'closed', name: '이유 없이 끝남', shot: { setup: after(quiet, () => window.app.set({ connections: window.app.get().connections.map(c => ({ ...c, endKind: 'closed' })) })), go: '/chat/c2', fixed: true, expect: '대화가 끝났어요' },
          note: '상대가 "끝난 것 같아요"를 눌렀거나, 나를 신고한 뒤 끝냈을 때입니다.',
          rules: [{ text: '왜 끝났는지는 알리지 않습니다.', status: 'done', from: `${TALK} 11` }] },
      ],
    },
    {
      id: 'room-end', title: '정중히 끝내기', path: '대화방 › 메뉴 › 정중히 끝내기',
      about: '마음이 식는 것은 잘못이 아닙니다. 말없이 사라지지 않게, 갈피가 대신 부드럽게 전합니다.',
      rules: [
        { text: '언제든 끝낼 수 있고, 이렇게 끝내면 무시로 세지 않습니다.', status: 'done', from: `${V2} 4.1` },
        { text: '상대를 신고한 뒤 끝내면 갈피의 말을 전하지 않고 닫습니다.', status: 'done', from: `${TALK} 7` },
        { text: '나눈 메시지는 지난 대화에서 다시 읽을 수 있습니다. 편지와 사진은 닫힙니다.', status: 'done', from: `${TALK} 2` },
      ],
      states: [
        { id: 'confirm', name: '끝내기 전', shot: { setup: after(room, talking), go: '/chat/end/preview-connection-1', fixed: true, expect: '정중히 끝낼까요?' },
          note: '상대에게 전할 말을 미리 보여 줍니다. 고칠 수는 없습니다.' },
        { id: 'with-meeting', name: '약속이 있을 때', shot: { setup: after(offered, accepted), go: '/chat/end/preview-connection-1', fixed: true, expect: '함께 취소되는 약속' },
          note: '앞으로의 약속도 함께 취소된다고 알려 줍니다.',
          rules: [{ text: '앞으로의 약속과 답을 기다리던 제안이 모두 취소됩니다. 이미 지난 약속은 남고, 다음 날 질문도 그대로 갑니다.', status: 'done', from: `${MEET} 4` }] },
        { id: 'with-ticket', name: '연결권을 맡겨 두었을 때', shot: { setup: after(room, () => window.app.set({ letters: window.app.get().letters.map(l => ({ ...l, reservedTicketId: 'sample-regular' })) })), go: '/chat/end/preview-connection-1', fixed: true, expect: '내 연결권' },
          note: '첫 답장이 오가기 전에 무료 사용자가 직접 끝낼 때 보입니다.',
          rules: [{ text: '먼저 끝낸 사람은 연결권을 쓰고, 상대는 돌려받습니다.', status: 'demo', when: '결제 작업 때', from: '결정 2026-11-08' }] },
      ],
    },
    {
      id: 'past-rooms', title: '대화 목록과 지난 대화', path: '홈 › 대화 › 지난 대화',
      about: '이어지고 있는 대화는 홈에 있고, 끝난 대화는 지난 대화에 이름만 남습니다.',
      rules: [
        { text: '지난 대화에는 사진 없이 이름만 보입니다. 지난 소개를 모아 보는 곳이 아닙니다.', status: 'done', from: `${RULES} 16` },
        { text: '"나가기"를 누르면 내 목록에서만 사라지고 다시 열 수 없습니다. 상대의 목록은 그대로입니다.', status: 'done', from: `${TALK} 2` },
        { text: '차단하거나 탈퇴해서 닫힌 대화는 지난 대화에도 남지 않습니다.', status: 'done', from: `${TALK} 7` },
      ],
      states: [
        { id: 'home', name: '홈의 대화', shot: { setup: after(quiet), go: '/friends', fixed: true, expect: '지난 대화' }, note: '갈피와 이어진 상대가 한 목록에 있습니다.' },
        { id: 'past', name: '지난 대화', shot: { setup: after(quiet), go: '/chats?section=past', fixed: true, expect: '나가기' }, note: '눌러서 나눈 메시지를 다시 읽습니다.' },
        { id: 'past-empty', name: '지난 대화가 없을 때', shot: { setup: after(() => window.app.get().loadScenario('waiting')), go: '/chats?section=past', fixed: true, expect: '아직 지난 대화가 없어요' }, note: '홈에는 지난 대화가 생긴 뒤에야 들어가는 길이 보입니다.' },
        { id: 'empty', name: '연결된 분이 없을 때', shot: { setup: after(() => window.app.get().loadScenario('waiting')), go: '/chats', fixed: true, expect: '아직 연결된 분이 없어요.' },
          note: '예전에 만든 대화 목록 화면입니다. 지금 앱에는 이 화면으로 가는 길이 없습니다. 홈의 대화가 대신합니다.' },
      ],
    },
    {
      id: 'friend-profile', title: '친구의 소개 프로필', path: '홈 › 친구 › 상대',
      about: '이어져 있는 동안 상대가 편지에 공개한 프로필을 다시 봅니다. 누르면 소개 편지가 그대로 열립니다.',
      rules: [
        { text: '친구 목록에는 지금 이어진 상대만 있습니다.', status: 'done', from: `${RULES} 16` },
        { text: '연결이 끝나면 목록에서 사라지고 프로필과 사진도 닫힙니다.', status: 'done', from: `${RULES} 16` },
      ],
      states: [
        { id: 'open', name: '이어져 있을 때', shot: { setup: after(room), go: '/friend/preview-connection-1', expect: '도윤' }, note: '편지 화면과 같습니다.' },
        { id: 'closed', name: '연결이 끝난 뒤', shot: { setup: after(quiet), go: '/friend/c2', fixed: true, expect: '지금은 이 소개 프로필을 볼 수 없어요.' }, note: '예전 주소로 들어와도 열리지 않습니다.' },
      ],
    },
    {
      id: 'meeting-propose', title: '약속 보내기', path: '대화방 › 메뉴 › 약속 보내기',
      about: '날짜와 시간, 장소를 골라 카드 한 장으로 보냅니다.',
      rules: [
        { text: '둘 중 누구나 보낼 수 있고, 상대가 수락해야 약속이 됩니다.', status: 'done', from: `${MEET} 4` },
        { text: '앞으로의 시간만 고를 수 있습니다. 장소는 {meeting.placeMaxChars}자까지 적습니다.', status: 'done', from: `${MEET} 6` },
        { text: '장소 검색은 아직 예시 장소 세 곳뿐입니다. 다른 곳은 직접 적습니다.', status: 'ask', from: `${MEET} 2와 코드 확인` },
      ],
      states: [
        { id: 'new', name: '새 약속', shot: { setup: after(room, talking), go: '/chat/meeting/preview-connection-1', expect: '언제 만날까요?' }, note: '날짜, 시간, 장소를 모두 채워야 보낼 수 있습니다.' },
        { id: 'places', name: '장소 고르기', shot: { setup: after(room, talking), go: '/chat/meeting/preview-connection-1?preview=venue-recommendations', expect: '장소 후기로 고른 곳' },
          note: '예시 후기로 채운 모습입니다. 후기가 모이기 전에는 장소 이름만 보입니다.',
          rules: [
            { text: '만난 사람들이 보태기로 고른 후기가 모이면 그 장소를 위에 올리고 까닭을 보여 줍니다.', status: 'done', from: `${MEET} 9` },
            { text: '내가 만남 뒤에 고른 기준("조용한 곳" 등)으로 장소를 추리는 것은 예시 계정에서만 됩니다.', status: 'demo', from: `${MEET} 3` },
          ] },
        { id: 'change', name: '다른 날 제안', shot: { setup: after(offered), go: '/chat/meeting/preview-connection-1?replyTo=weekend-walk', expect: '변경 제안 보내기' },
          note: '받은 제안의 날짜와 장소가 채워져 있습니다. 하나라도 바꿔야 보낼 수 있습니다.' },
      ],
    },
    {
      id: 'meeting-card', title: '약속 카드', path: '대화방 안',
      about: '보낸 약속은 대화 사이에 카드로 놓이고, 두 사람에게 같은 상태로 보입니다.',
      rules: [
        { text: '답하지 않아도 아무 일도 생기지 않습니다. 답을 재촉하는 말도 없습니다.', status: 'done', from: `${MEET} 4` },
        { text: '두 사람이 동시에 눌러도 하나만 정해집니다.', status: 'done', from: `${MEET} 6` },
        { text: '확정·변경·취소는 대화 사이에 한 줄로 남습니다.', status: 'done', from: `${MEET} 4` },
      ],
      states: [
        { id: 'received', name: '제안을 받음', shot: { setup: after(offered), go: ROOM, expect: '조금 더 이야기하고 싶어요' },
          note: '수락하거나, 다른 날을 제안하거나, 미룹니다.',
          rules: [{ text: '미루면 "조금 더 이야기하고 싶어요"가 내 말로 전해집니다.', status: 'done', from: `${MEET} 4` }] },
        { id: 'sent', name: '제안을 보냄', shot: { setup: after(room, talking, () => { const { app } = window; const [place] = app.find('mock/meeting-places.ts').meetingPlaces; const when = new Date(Date.now() + 3 * 86_400_000); when.setHours(15, 0, 0, 0);
          app.get().sendToPerson('preview-connection-1', '약속 제안', { when: when.toISOString(), place: place.place, address: place.address, venueId: place.venueId }); }), go: ROOM, fixed: true, expect: '제안 수정' },
          note: '상대가 답하기 전에는 고쳐서 다시 보낼 수 있습니다. 앞의 카드는 "이전 제안"이 됩니다.' },
        { id: 'confirmed', name: '확정', shot: { setup: after(offered, accepted), go: ROOM, expect: '확정된 약속' },
          note: '가장 가까운 약속이 대화방 위에 고정됩니다.',
          rules: [{ text: '한 대화방에 약속이 여럿일 수 있습니다.', status: 'done', from: `${MEET} 4` }] },
        { id: 'change', name: '변경 제안을 받음', shot: preview('venue-change', { expect: '변경 제안' }),
          note: '수락하기 전까지는 원래 약속이 그대로입니다.',
          rules: [{ text: '거절하면 "원래 약속대로 만나요"가 내 말로 전해집니다.', status: 'done', from: `${MEET} 4` }] },
        { id: 'changed', name: '변경됨', shot: preview('venue-changed', { expect: '약속 장소가 변경됐어요' }), note: '무엇이 바뀌었는지 한 줄로 남습니다.' },
        { id: 'cancelled', name: '취소됨', shot: preview('venue-cancelled', { expect: '약속이 취소됐어요' }), note: '누가 취소했는지는 따로 적지 않습니다.' },
      ],
    },
    {
      id: 'meeting-detail', title: '약속 상세', path: '대화방 › 확정된 약속',
      about: '확정된 약속의 날짜와 장소를 보고, 바꾸거나 취소합니다.',
      rules: [
        { text: '둘 중 누구나 바꾸자고 하거나 취소할 수 있습니다. 취소는 상대의 동의가 필요 없습니다.', status: 'done', from: `${MEET} 4` },
        { text: '약속 시각 전에 여기서 취소하면 나오지 않은 것으로 세지 않습니다.', status: 'done', from: `${V2} 4.4` },
        { text: '약속 전날이나 당일에 알려 주지 않습니다.', status: 'ask', from: `${MEET} 3과 코드 확인` },
      ],
      states: [
        { id: 'confirmed', name: '확정된 약속', shot: { setup: after(offered, accepted), go: WALK, fixed: true, expect: '님과의 약속' }, note: '주소가 있으면 네이버지도로 열어 볼 수 있습니다. 직접 적은 장소에는 지도 단추가 없습니다.' },
        { id: 'pending', name: '변경 제안 중', shot: { setup: after(offered, accepted, () => { const { app } = window; const p = app.find('mock/meeting-places.ts').meetingPlaces[1]; const m = app.get().meetings[0];
          app.get().sendToPerson('preview-connection-1', '약속 변경 제안', { when: m.date, place: p.place, address: p.address, venueId: p.venueId }, 'weekend-walk'); }), go: WALK, fixed: true, expect: '두 분이 동의하면 이 일정으로 바뀌어요.' }, note: '보낸 변경 제안이 답을 기다립니다.' },
        { id: 'cancel', name: '취소 확인', shot: { setup: after(offered, accepted), go: WALK, tap: ['약속 취소'], fixed: true, expect: '이 약속을 취소할까요?' }, note: '확인창으로 한 번 더 묻습니다. 까닭은 묻지 않습니다.' },
      ],
    },
    {
      id: 'after-meeting', title: '만난 다음 날', path: '갈피 대화방',
      about: '갈피가 두 사람에게 따로 한 번씩 묻습니다. 답은 상대에게 가지 않습니다.',
      rules: [
        { text: '약속 다음 날 아침 {meeting.askFromKstHour}시가 지나면 묻습니다. 그날 못 물었으면 이틀째까지만 묻고, 다시 묻지 않습니다.', status: 'done', from: `${MEET} 4` },
        { text: '질문에 상대 이름을 넣지 않습니다. 예시 계정에서는 이름을 넣어 묻습니다.', status: 'done', from: `${MEET} 5` },
        { text: '만난 뒤에 대화를 끝냈어도 묻습니다. 예시 계정에서는 끝난 대화를 묻지 않습니다.', status: 'done', from: `${MEET} 2` },
        { text: '무엇을 골랐는지 상대에게 알리지 않습니다.', status: 'done', from: `${RULES} 10.2` },
      ],
      states: [
        { id: 'ask', name: '묻기', shot: { setup: after(met, asked), go: '/galpi/chat', fixed: true, expect: '어제 잘 만나셨어요?' }, note: '다섯 가지 중 하나를 고릅니다. 고르지 않아도 됩니다.' },
        { id: 'met', name: '만났어요', shot: { setup: after(met, asked, () => window.app.answered('met')), go: '/galpi/chat', fixed: true, expect: '직접 만나 보니 어땠어요?' },
          note: '이어서 갈피와 평소처럼 이야기합니다.',
          rules: [
            { text: '들려준 이야기는 서고의 "만난 뒤 이야기"에 쌓이고 다음 소개에 쓰입니다.', status: 'done', from: `${MEET} 5` },
            { text: '예시 장소에서 만났으면 장소 후기를 남길 자리가 함께 보입니다.', status: 'done', from: `${MEET} 4` },
          ] },
        { id: 'no-show', name: '상대가 나오지 않았어요', shot: { setup: after(met, asked, () => window.app.answered('noShow')), go: '/galpi/chat', fixed: true, expect: '많이 속상했겠어요' },
          note: '위로만 건네고 더 캐묻지 않습니다.',
          rules: [{ text: '이 답이 노쇼를 세는 유일한 길입니다. 자세한 것은 "무시·노쇼·기다림"에 있습니다.', status: 'done', from: `${V2} 4.4` }] },
        { id: 'not-met', name: '못 만남·미룸', shot: { setup: after(met, asked, () => window.app.answered('postponed')), go: '/galpi/chat', fixed: true, expect: '여기까지 할게요' }, note: '여기서 멈춥니다. 새 날짜는 두 사람이 다시 정합니다.' },
        { id: 'criterion', name: '바꿀 점 하나', shot: { setup: after(met, () => { const { app } = window; app.get().openGalpiChat(); app.get().sendToGalpi('만났어요'); app.get().sendToGalpi('조용한 곳이면 이야기하기 더 편했을 것 같아요'); }), go: '/galpi/chat', expect: '다음에 참고하면 좋을 점을 하나 남길까요?' },
          note: '예시 계정에만 있는 카드입니다.',
          rules: [{ text: '로그인한 계정에서는 쓰지 않습니다. 카드 대신 갈피와의 대화로 듣기로 했습니다.', status: 'demo', from: `${MEET} 2` }] },
      ],
    },
    {
      id: 'venue-review', title: '장소 후기', path: '설정 › 내 장소 후기',
      about: '상대가 아니라 장소에 대한 후기입니다. 이야기하기 좋은 곳을 찾는 데 씁니다.',
      rules: [
        { text: '갈피에게 "만났어요"라고 답한 약속만 후기를 남길 수 있습니다.', status: 'done', from: `${MEET} 6` },
        { text: '한 줄 글은 나만 봅니다. 고른 항목도 내가 동의해야 이름 없이 모읍니다.', status: 'done', from: `${MEET} 4` },
        { text: '후기를 지우면 모은 것에서도 빠집니다.', status: 'done', from: '코드 확인(장소 후기 화면)' },
        { text: '직접 적은 장소는 로그인한 계정에서 후기를 남길 수 없습니다.', status: 'done', from: `${MEET} 11` },
      ],
      states: [
        { id: 'none', name: '후기를 남길 곳이 없을 때', shot: { setup: after(() => window.app.get().loadScenario('waiting')), go: '/me/venue-reviews', fixed: true, expect: '아직 후기를 남길 장소가 없어요' }, note: '만난 뒤에 채워집니다.' },
        { id: 'list', name: '만난 장소', shot: { setup: after(met, () => window.app.set({ meetings: window.app.get().meetings.map(m => ({ ...m, attendance: 'met' })) })), go: '/me/venue-reviews', fixed: true, expect: '장소 후기 남기기' },
          note: '만난 날짜와 장소만 보이고 누구와 만났는지는 적지 않습니다.',
          rules: [{ text: '로그인한 계정에서는 저장한 뒤에도 "장소 후기 남기기"로 보입니다. 눌러 들어가면 쓴 글이 있습니다.', status: 'fix', when: '다듬기 때', from: 'BACKLOG 13' }] },
        { id: 'write', name: '후기 쓰기', shot: { setup: after(met, () => window.app.set({ meetings: window.app.get().meetings.map(m => ({ ...m, attendance: 'met' })) })), go: '/me/venue-review/first-cafe', expect: '이곳에서 대화하기 어땠나요?' }, note: '하나만 고르거나 한 줄만 적어도 됩니다.' },
      ],
    },
  ],
  policy: [
    { title: '대화가 이뤄지는 때', rules: [
      { text: '서로 수락하고, 첫 메시지에 첫 답장이 온 순간 연결 한 번으로 셉니다.', status: 'done', from: `${V2} 3.4` },
      { text: '첫인사 {credit.firstGreetingHours}시간, 첫 답장 {credit.firstReplyHours}시간입니다. 지나도 방은 닫히지 않습니다.', status: 'done', from: `${TALK} 4·5` },
      { text: '한 번 정해진 결과는 나중에 바뀌지 않습니다.', status: 'done', from: `${TALK} 5` },
      { text: '연결권을 쓰거나 돌려주는 일은 이 결과를 보고 합니다.', status: 'todo', when: '결제 작업 때', from: 'BACKLOG 13' },
    ] },
    { title: '사람 대화방에 없는 것', rules: [
      { text: '읽음 표시, 접속 상태, 답장 재촉. 앞으로도 넣지 않습니다.', status: 'done', from: `${RULES} 16` },
      { text: '갈피의 끼어들기. 말을 붙여 주거나 대신 답하지 않습니다.', status: 'done', from: `${V2} 4.2` },
      { text: '연락처를 주고받자는 권유.', status: 'done', from: `${RULES} 하드룰 5` },
    ] },
    { title: '약속과 만남', rules: [
      { text: '약속은 상대가 수락해야 확정되고, 바꿀 때도 상대가 수락해야 바뀝니다.', status: 'done', from: `${MEET} 4` },
      { text: '취소는 혼자 할 수 있습니다. 대화를 끝내거나 차단해도 앞으로의 약속은 취소됩니다.', status: 'done', from: `${MEET} 4·6` },
      { text: '만남 당일에는 앱 안의 음성통화로 연락합니다.', status: 'todo', when: '아직 정하지 않음', from: `${RULES} 하드룰 5` },
      { text: '탈퇴하고 시간이 지나면 그 사람이 낀 약속의 장소와 그 사람의 참석 답을 지웁니다. 기간은 법무 확인 전이라 임시 값입니다.', status: 'done', from: `${WAIT} 8` },
    ] },
    { title: '만난 뒤', rules: [
      { text: '두 사람에게 따로 묻고, 답은 서로에게 보이지 않습니다.', status: 'done', from: `${RULES} 10.2` },
      { text: '갈피가 듣는 만남 이야기에는 상대를 알아볼 수 있는 정보를 적지 않습니다.', status: 'done', from: `${MEET} 5` },
      { text: '만남 이야기는 무료 대화 횟수에 세지 않습니다.', status: 'done', from: `${MEET} 11` },
    ] },
  ],
  asks: [
    { no: 9, first: true, q: '두 사람이 원하면 연락처를 나눌 수 있게 할까요?', screen: 'room', state: 'masked',
      now: '하드룰은 "할 수 있되 권하지 않는다"인데, 지금은 전화번호를 적으면 설명 없이 가려집니다. 앱 안의 음성통화도 아직 없어서, 만나는 날 길이 엇갈리면 대화방밖에 없습니다.',
      options: ['가리되, 가려진 까닭을 한 줄로 알려 주기', '대화가 이뤄진 뒤 두 사람이 모두 동의하면 가리지 않기', '지금처럼 말없이 가리기'],
      pick: '가리되, 가려진 까닭을 한 줄로 알려 주기. 서로 번호를 나누는 것은 만남이 실제로 생긴 뒤 다시 봅니다. 초기에는 안전이 먼저입니다.', from: 'AGENTS.md 하드룰 5, 사람과의 대화 설계 7' },
    { no: 16, q: '약속 전에 한 번 알려 줄까요?', screen: 'meeting-detail', on: ['meeting-card'],
      now: '확정된 약속은 대화방 위에만 보입니다. 앱을 열지 않으면 잊을 수 있고, 나오지 않은 사람은 소개가 멈출 수 있습니다.',
      options: ['전날 저녁 갈피가 두 사람에게 따로 한 번', '당일 아침에 한 번', '알리지 않기'],
      pick: '전날 저녁 갈피가 두 사람에게 따로 한 번. 못 가게 됐으면 그때 바꾸거나 취소할 시간이 있습니다. 상대가 알아챌 일이 없어 재촉도 아닙니다.', from: '약속과 만남 설계 3(이번에 하지 않은 것)' },
    { no: 11, first: true, q: '출시 때 장소는 어떻게 고르게 할까요?', screen: 'meeting-propose', on: ['venue-review'], state: 'places',
      now: '장소 검색에 성수동 예시 장소 세 곳만 나옵니다. 다른 동네에서 만나는 사람에게도 이 세 곳이 보입니다.',
      options: ['실제 장소 검색을 붙이기(바깥 서비스 가입 필요)', '예시 장소를 빼고 직접 적게만 하기', '지금처럼 두기'],
      pick: '실제 장소 검색을 붙이기. 장소 후기도 검색에서 고른 곳이라야 모입니다. 출시까지 못 붙이면 예시 장소를 빼고 직접 적게 합니다.', from: '약속과 만남 설계 2·3' },
    { no: 26, q: '대화와 약속에 쓰는 새 문구를 이대로 확정할까요?', screen: 'room', on: ['room-end', 'after-meeting'], state: 'fade',
      now: '아직 초안인 말: 알림 "새 메시지가 왔어요"와 "갈피가 전할 말이 있어요", "대화가 끝났어요", 나가기 확인 "이 대화를 내 목록에서 지울까요? 다시 열 수 없어요.", "어제 잘 만나셨어요?", "대화가 끝난 것 같나요?" 카드, 그리고 "보내지 못했어요. 다시 눌러 주세요." 같은 실패 안내입니다.',
      options: ['이대로 확정', '고칠 말을 알려 주기'],
      pick: '읽어 보고 걸리는 말만 고치기.', from: 'BACKLOG 12·13' },
  ],
};
