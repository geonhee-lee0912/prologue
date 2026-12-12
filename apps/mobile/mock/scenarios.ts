/**
 * 미리보기 시나리오 — 설정 탭의 개발용 패널에서 바꾼다.
 * 이름·문구는 모두 mock 이다.
 */
import { emptyState, firstHomeIntroduction, profile } from '../domain/fixtures';
import { acceptMeeting, answerLetter, endConnection, markGalpiRead, recordSharingConsent, sendToPerson, simulateMutualAccept } from '../domain/actions';
import { INTERVIEW_QUESTIONS } from '../domain/galpi-script';
import { createLetter, pinnedLetter } from '../domain/letters';
import { firstMeetingPreference } from '../domain/letter-taste';
import { selectPreviewIntroduction } from './introduction-members';
import { activeFeedbackCriteria, useFeedbackCriterion } from '../domain/meeting-feedback';
import { remainingIntroductions, type IntroductionCriteria } from '../domain/introduction-criteria';
import { introductionsPausedForNoShow } from '../domain/no-show';
import { gathering, LAUNCH_READY_NOTE } from '../domain/launch';
import { meetingPlaces } from './meeting-places';
import { addDays, endOfLocalDay, localDateKey } from '../domain/time';
import type { AppState, Connection, Letter } from '../domain/types';
import minjunPortrait from './letter-art/minjun-portrait.jpg';
import doyunPortrait from './letter-art/doyun-portrait.jpg';
import seojunPortrait from './seojun-portrait.jpg';
// 크기를 줄인 미리보기 사진. 서울숲: Qhairy (CC BY 4.0), 빵: 퍼블릭 도메인.
// https://commons.wikimedia.org/wiki/File:Seoul_Forest_Walk_Path.jpg · https://creativecommons.org/licenses/by/4.0/
// https://commons.wikimedia.org/wiki/File:Croissants.jpg
import doyunForest from './letter-art/doyun-forest.jpg';
import doyunBread from './letter-art/doyun-bread.jpg';
// 편지에 덧붙인 사진. Curvasingh, CC0; 크기 조정. https://commons.wikimedia.org/wiki/File:Prasads_climbing_wall.jpg
import doyunClimbing from './letter-art/doyun-climbing.jpg';

export type ScenarioKey =
  | 'firstRun'
  | 'waiting'
  | 'trialEnded'
  | 'considering'
  | 'interviewMidway'
  | 'meetingAreaCheck'
  | 'firstIntroReady'
  | 'letterTwo'
  | 'letterOne'
  | 'meetingAndLetter'
  | 'connected'
  | 'noShowNotice'
  | 'longWait'
  | 'passStreak'
  | 'gathering'
  | 'newsAsk'
  | 'quietChat';

export const SCENARIO_LABELS: Record<ScenarioKey, string> = {
  firstRun: '첫 실행',
  waiting: '기다리는 중',
  trialEnded: '자유 대화 체험 종료',
  considering: '편지 고민 중',
  interviewMidway: '인터뷰 중간',
  meetingAreaCheck: '첫 소개 준비 · 만날 지역 확인',
  firstIntroReady: '첫 소개 준비 완료 · 편지 대기',
  letterTwo: '편지 (두 분 중 고르기)',
  letterOne: '첫 소개 편지 도착',
  meetingAndLetter: '만남 다음 날 + 편지',
  connected: '서로 수락',
  noShowNotice: '노쇼 알림 · 소명 기간',
  longWait: '편지 없이 12일 · 구독 중',
  passStreak: '연속 3번 넘겨짐',
  gathering: '출시 전 · 소개 열리기 전 64%',
  newsAsk: '갈피가 소식 질문을 물음',
  quietChat: '대화 뒤 이틀째 답 없음 · 정중히 끝난 대화',
};

// RibhavAgrawal, Pixabay Content License. 가상 인물 사진 9389101(민준), 8983478(도윤).
function portraitUri(source: number | string): string {
  if (typeof source === 'string') return source;
  const { Asset } = require('expo-asset') as typeof import('expo-asset');
  return Asset.fromModule(source).uri;
}

const PROFILES = {
  a: profile('민준', {
    photoUri: portraitUri(minjunPortrait),
    age: 31,
    area: '마포',
    practical: ['비흡연'],
    badges: ['재직 확인'],
    allowedConditions: ['연구원'],
    // 인증하고 공개를 고른 조건, 공개하지 않은 조건이 내 필터에 맞았다는 사실 (컨셉 v2 6장)
    verifiedConditions: ['연 소득 · 5천만 원 이상 (2026년 11월 인증)'],
    conditionsConfirmed: true,
    selfIntroduction: '주말 아침엔 빵집에 가요. 좋아하는 빵을 하나씩 고르고 창가 자리에 오래 앉아 있는 편이에요. 처음 만나는 사람과도 그런 곳에서 여유롭게 얘기하고 싶어요.',
    why: '민준 님은 단골 빵집에 손님이 뜸한 시간을 알아 뒀대요. 창가 자리에서 마주 앉아 느긋하게 이야기 나누는 첫 만남을 좋아한다고 해요.',
  }),
  b: profile('도윤', {
    photoUri: portraitUri(doyunPortrait),
    additionalPhotoUris: [portraitUri(doyunForest), portraitUri(doyunBread), portraitUri(doyunClimbing)],
    selfIntroduction: '성동에서 지내요. 제 휴대폰 지도에는 언젠가 가 볼 국숫집과 이미 세 번은 간 빵집이 섞여 있어요. 누군가 동네에 놀러 온다고 하면 그 지도를 열어 보는 것부터 신이 나요.\n\n요즘은 클라이밍을 배우고 있어요. 잘하는 건 아직 없지만, 몇 주째 안 되던 동작이 되는 날이면 집에 오는 길에 꼭 붕어빵을 사 먹어요.',
    age: 33,
    area: '서울 성동구',
    practical: ['직장인 · 제품 디자인', '미혼', '비흡연', '결혼 생각 있음',
      '음주 · 특별한 날에만 마셔요', '연애를 시작할 때 · 천천히 서로를 알아가며 연인이 되는 게 편해요'],
    allowedConditions: ['178cm', '학력 구분 · 대학교', '전공 · 산업디자인', '취미 · 클라이밍 · 동네 빵집 찾기',
      '계약 연봉 구간 · 5천만~6천만 원 (2026년 계약)', '추가 활동 · 주말 사진 모임'],
    badges: ['재직 확인'],
    approvedStoryParagraphs: [
      '처음 만난 자리에서는 이야기를 듣는 편이에요. 어느 집 빵이 맛있는지 한참 이야기하다가 다음 주에 같이 사러 간 적도 있대요.',
    ],
    approvedValues: [
      { title: '함께하는 주말에도 각자의 시간',
        story: '도윤 님이 그리는 주말은 아침부터 저녁까지 일정이 꽉 찬 날과는 조금 달라요. 오전에는 각자 운동을 하거나 늦잠을 자고, 오후쯤 만나 늦은 점심을 먹는 날이 좋대요. 따로 보낸 반나절 덕분에 밥상에서 서로에게 들려줄 얘기가 생기는 게 좋다고 해요.' },
      { title: '서운할 땐 다시 얘기할 시간 정하기',
        story: '서운한 일이 생긴 자리에서 바로 말을 꺼내기는 어렵대요. 생각을 정리하다 보니 상대는 영문도 모르고 기다린 적이 있었거든요. 그 뒤로는 잠깐 시간이 필요하다는 것과 저녁에 먼저 전화하겠다는 것을 같이 전해요. 얘기를 끝내는 데 시간이 걸려도 그 전화는 꼭 하고 싶대요.' },
      { title: '작은 취향을 기억하는 다정함',
        story: '친구가 빵을 먹을 때마다 건포도를 골라내는 걸 본 적이 있대요. 다음번에 만날 땐 건포도 없는 빵을 사 갔는데, 친구가 그걸 기억했냐며 한참 웃었어요. 도윤 님은 연인 사이에서도 그런 순간이 많았으면 한대요. 좋아하는 걸 한 번에 맞히기보다 만나면서 하나씩 알아가는 재미가 있다고요.' },
    ],
    why: '도윤 님은 처음 만난 자리에서는 이야기를 듣는 편이에요. 동네 지도를 펼쳐 놓고 서로 좋아하는 가게부터 이야기해 보면 좋겠어요.',
  }),
  c: profile('서준', {
    photoUri: portraitUri(seojunPortrait), age: 29, area: '서울 마포구', badges: [],
    selfIntroduction: '마포에서 일해요. 쉬는 날에는 카메라 들고 경의선숲길을 걸어요. 처음 만나는 날에도 나란히 걸으면서 이야기를 시작하는 게 좋아요.',
    why: '서준 님은 쉬는 날 카메라를 챙겨 경의선숲길을 걸어요. 산책하다 마음에 든 풍경을 한 장씩 남기는 분이에요.',
  }),
};

/** 여러 연결이 있는 홈의 행 디자인을 보는 개발용 예시. */
export function chatRowsPreview(now: Date): Pick<AppState, 'connections' | 'letters'> {
  const examples = [
    { name: '유진', area: '연남', minutesAgo: 12, unread: true, lines: ['말씀하신 책방 찾아봤어요.', '토요일에 책방 앞에서 만날까요?'] },
    { name: '수아', area: '성수', minutesAgo: 85, unread: false, lines: ['저도 그 전시 궁금했어요. 보고 나서 근처에서 커피 한 잔 마시면서 감상도 이야기해요!'] },
  ];
  const letters: Letter[] = [];
  const connections = examples.map(({ name, area, minutesAgo, unread, lines }, i): Connection => {
    const at = now.getTime() - minutesAgo * 60000;
    const id = `chat-list-example-${i}`;
    const letter = createLetter({ id: `letter-${id}`, candidates: [{ id, storyLine: '동네 산책을 좋아해요.' }],
      profiles: { [id]: profile(name, { area }) }, sentAt: new Date(at - 86400000) });
    letters.push({ ...letter, status: 'connected' });
    const messages = lines.map((text, j) => ({
      id: `${id}-${j}`, from: 'them' as const, text, at: new Date(at - (lines.length - 1 - j) * 60000).toISOString(),
    }));
    return { id, name, letterId: letter.id, photoUri: null, ended: false, celebrated: true, messages,
      lastReadAt: unread ? null : new Date(at).toISOString() };
  });
  return { letters, connections };
}

const STORY = {
  a: { id: 'a', storyLine: '주말마다 동네 빵집을 하나씩 찾아다니는 분',
    introductionReason: [
      '제가 소개해 드리고 싶은 민준 님은 주말 아침마다 동네 빵집에 들러요. 손님이 뜸한 시간에 창가 자리를 잡고, 그날 먹고 싶은 빵을 하나 고른대요.',
      '처음 만나는 사람과도 그런 자리에 앉아 여유롭게 얘기하고 싶다는 소개글이 눈에 들어왔어요. 갓 나온 빵을 나누면서 한 가지 이야기를 오래 이어갈 수 있겠다고 생각했어요.',
      '창가에 마주 앉으면 서로 고른 빵 얘기부터 자연스레 시작할 수 있겠어요. 요즘 자주 찾는 가게가 있는지도 궁금해지고요.',
    ].join('\n\n') },
  b: { id: 'b', storyLine: '동네의 맛있는 가게를 지도에 담아 두는 분',
    introductionReason: [
      '제가 소개해 드리고 싶은 도윤 님은 동네 맛집을 지도에 하나씩 저장해요. 누군가 놀러 온다고 하면 그동안 모아 둔 지도를 먼저 열어 본대요.',
      '지도에 아직 가 보지 못한 국숫집과 세 번이나 간 빵집이 함께 있다는 소개글이 기억에 남았어요. 어디부터 가고 싶은지 묻는 것만으로도 좋아하는 동네 이야기가 열리겠어요.',
      '처음엔 자주 가는 가게 하나씩 얘기해 봐도 좋겠어요. 도윤 님 지도에 어떤 곳이 저장돼 있는지도 궁금해요.',
    ].join('\n\n') },
  c: { id: 'c', storyLine: '카메라를 챙겨 동네 숲길을 걷는 분',
    introductionReason: [
      '제가 소개해 드리고 싶은 서준 님은 마포에서 일해요. 쉬는 날에는 카메라를 챙겨 경의선숲길을 걸어요.',
      '첫 만남에도 나란히 걸으며 이야기를 시작하는 게 좋다고 해요. 무엇을 찍고 싶어 걸음을 멈췄는지 물으면 그날 본 풍경을 함께 떠올릴 수 있겠어요.',
      '언젠가 함께 걸을 때는 같은 길에서 각자 눈에 들어온 걸 한 가지씩 이야기해 봐도 좋겠어요.',
    ].join('\n\n') },
};

/** 같은 연결을 각각의 수신자에게 내려준 상태로 재현한다. */
export function firstPagePreview(viewer: '지은' | '도윤', now: Date, photos: string[] = []): AppState {
  const received = viewer === '지은' ? PROFILES.b : profile('지은', {
    age: 29, area: '성수',
    approvedStoryParagraphs: ['지은 님은 산책하다 우연히 발견한 가게를 기억해 뒀다가 주말에 다시 들르곤 한대요.'],
    why: '도윤 님이 좋아하는 동네 이야기를 나누다 보면 지은 님과 편하게 가까워질 수 있을 것 같아요.',
  });
  const letter = createLetter({
    id: viewer === '지은' ? 'L-next' : 'L-for-doyun', sentAt: now,
    candidates: [{ id: 'partner', storyLine: '', introductionReason: viewer === '지은' ? STORY.b.introductionReason : received.why }],
    profiles: { partner: photos.length ? { ...received, photoUri: photos[0], additionalPhotoUris: photos.slice(1) } : received },
  });
  let sequence = 0;
  const base = emptyState();
  return simulateMutualAccept({
    ...base, userName: viewer, localIntroductionViewer: viewer === '도윤' ? 'b' : 'reader',
    me: viewer === '도윤' ? { ...base.me, age: PROFILES.b.age } : base.me,
    letters: [{ ...letter, status: 'acceptedWaiting' }],
  }, letter.id, { now, newId: () => `preview-connection-${++sequence}` });
}

/** 첫 답장이 도착하고 지은이 대화방을 다시 열기 전의 개발용 예시. */
export function firstReplyPreview(now: Date, photos: string[] = []): AppState {
  return withFirstReply(firstPagePreview('지은', now, photos), now);
}

/** 첫 소개를 수락한 홈에서 이어지는 서준과 도윤의 첫 답장. */
export function firstLetterReplyPreview(now: Date): AppState {
  const connectedAt = new Date(now.getTime() - 2 * 60_000);
  let sequence = 0;
  const ctx = { now: connectedAt, newId: () => `first-letter-event-${++sequence}` };
  let state = SCENARIOS.letterOne(connectedAt);
  state = recordSharingConsent(state, 'L-one', 'me', ctx);
  state = recordSharingConsent(state, 'L-one', 'other', ctx);
  state = answerLetter(state, 'L-one', 'accept', ctx, { ticketId: 'sample-regular' });
  let roomSequence = 0;
  const roomCtx = { now: connectedAt, newId: () => `preview-connection-${++roomSequence}` };
  return withFirstReply(simulateMutualAccept(markGalpiRead(state, ctx), 'L-one', roomCtx), now);
}

function withFirstReply(state: AppState, now: Date): AppState {
  const [conversation] = state.connections;
  return {
    ...state,
    connections: [{
      ...conversation,
      // 첫인사보다 연결이 늦으면 첫인사가 기한 계산에서 빠져 '첫 답장' 기한이 다시 뜬다 (화면 검토 2026-12-11)
      connectedAt: new Date(Math.min(Date.parse(conversation.connectedAt ?? now.toISOString()), now.getTime() - 2 * 60_000)).toISOString(),
      celebrated: true,
      messages: [
        { id: 'greeting', from: 'me', at: new Date(now.getTime() - 60000).toISOString(),
          text: '안녕하세요, 도윤 님! 요즘 자주 걷는 길이 있으세요?' },
        { id: 'reply', from: 'them', at: now.toISOString(),
          text: '반가워요! 저는 요즘 서울숲을 자주 걸어요.' },
      ],
    }],
  };
}

/** 도윤에게 약속 제안을 받은 지은의 대화방. */
export function receivedMeetingPreview(now: Date): AppState {
  const state = firstReplyPreview(now);
  const when = addDays(now, 1);
  when.setHours(18, 30, 0, 0);
  state.connections[0].messages.push({
    id: 'weekend-walk', from: 'them', at: now.toISOString(), text: '약속 제안 · 서울숲역 3번 출구',
    meetingProposal: { when: when.toISOString(), place: '서울숲역 3번 출구' },
  });
  return state;
}

/** 장소 검색 시연에서 방금 보낸 제안을 상대가 받은 같은 메시지로 연다. */
export function showMeetingToRecipient(sender: AppState, now: Date): AppState & { previewVenueReviews: Record<string, never> } {
  const recipient = firstPagePreview(sender.userName === '도윤' ? '지은' : '도윤', now);
  recipient.meetings = sender.meetings.filter(m => m.connectionId === sender.connections[0].id)
    .map(({ proposalId, place, address, venueId, date }) => ({
      connectionId: recipient.connections[0].id, proposalId, place, address, venueId, date, feedbackGiven: false,
    }));
  recipient.connections[0].ended = sender.connections[0].ended;
  recipient.connections[0].endedAt = sender.connections[0].endedAt;
  recipient.connections[0].connectedAt = sender.connections[0].connectedAt;
  const endKind = sender.connections[0].endKind;
  recipient.connections[0].endKind = endKind === 'me' ? 'them' : endKind === 'them' ? 'me' : endKind;
  recipient.connections[0].messages = sender.connections[0].messages.map(message => message.from === 'system' ? message : ({
    ...message, from: message.from === 'me' ? 'them' : 'me',
  }));
  return { ...recipient, previewVenueReviews: {} };
}

export function receivedPlacePreview(now: Date): AppState {
  const state = receivedMeetingPreview(now);
  const offer = state.connections[0].messages.at(-1)!;
  const { place, address } = meetingPlaces[0];
  offer.text = '약속 제안 · ' + place;
  Object.assign(offer.meetingProposal!, { place, address, venueId: meetingPlaces[0].venueId });
  offer.from = 'me';
  return showMeetingToRecipient(state, now);
}

/** 약속을 확정한 도윤이 연결을 끝낸 직후 지은이 홈을 여는 예시. */
export function partnerEndedPreview(now: Date): AppState {
  const sender = receivedPlacePreview(now);
  const room = sender.connections[0];
  const confirmed = acceptMeeting(sender, room.id, 'weekend-walk', { now, newId: () => 'meeting-confirmed' });
  return showMeetingToRecipient(endConnection(confirmed, room.id, now), now);
}

/** 수락 전후 화면을 실제 약속 변경 동작으로 준비한다. */
export function placeChangePreview(now: Date, accepted: boolean): AppState {
  const received = receivedPlacePreview(now);
  const room = received.connections[0];
  const original = room.messages.at(-1)!;
  let sequence = 0;
  const ctx = { now, newId: () => 'place-change-' + ++sequence };
  const confirmed = acceptMeeting(received, room.id, original.id, ctx);
  const { place, address } = meetingPlaces[1];
  const sent = sendToPerson(confirmed, room.id, '약속 변경 제안 · ' + place, ctx,
    { when: original.meetingProposal!.when, place, address, venueId: meetingPlaces[1].venueId }, original.id);
  const recipient = showMeetingToRecipient(sent, now);
  const revision = recipient.connections[0].messages.at(-1)!;
  return accepted ? acceptMeeting(recipient, room.id, revision.id, ctx) : recipient;
}

/** 인터뷰를 마치고 기다리는 보통의 상태 */
function previewTickets(): AppState['tickets'] {
  return [
    { id: 'sample-free', kind: 'free' },
    { id: 'sample-regular', kind: 'regular' },
  ];
}

function settled(now: Date): AppState {
  const day = (n: number) => addDays(now, n).toISOString();
  return {
    ...emptyState(),
    tickets: previewTickets(),
    interview: { step: 12, completed: true },
    chapters: [
      { id: 'ch1', title: '첫 장 — 요즘의 나', addedAt: day(-6) },
      { id: 'ch2', title: '두 번째 장 — 나를 둘러싼 사람들', addedAt: day(-5) },
      { id: 'ch3', title: '세 번째 장 — 내가 바라는 관계', addedAt: day(-5) },
    ],
    galpiMessages: [
      { id: 'g1', kind: 'text', from: 'galpi', text: '주말 이야기 들려줘서 고마워요. 다음에도 편하게 들려주세요.', at: day(-5) },
      { id: 'g2', kind: 'text', from: 'galpi', text: '퇴근길 산책 얘기에 갈피가 끼워져 있어요. 요즘도 걸어요? 🌿', at: day(-1) },
      { id: 'g3', kind: 'text', from: 'me', text: '응 어제도 한강까지 걸었어', at: day(-1) },
      { id: 'g4', kind: 'text', from: 'galpi', text: '한강까지요? 꽤 먼 길인데. 걸을 때 주로 무슨 생각 해요?', at: day(-1) },
      { id: 'g5', kind: 'lightIntroInvite', from: 'galpi', at: now.toISOString() },
    ],
    galpiLastReadAt: day(-1),
    tasteCards: [
      { id: 'tc-today', date: localDateKey(now), options: ['비 오는 날 작은 서점', '새벽 한강 라면'], picked: null },
    ],
    lightIntros: [
      {
        id: 'li1',
        name: '현우',
        photoUri: null,
        age: 30,
        area: '합정',
        oneLine: '사진 찍으러 혼자 여행 다녀요',
        status: 'new',
        expiresAt: endOfLocalDay(now).toISOString(),
      },
      {
        id: 'li2',
        name: '서준',
        photoUri: null,
        age: 32,
        area: '연남',
        oneLine: '주말 아침마다 테니스를 쳐요',
        status: 'new',
        expiresAt: endOfLocalDay(now).toISOString(),
      },
    ],
    lastVisitAt: day(-1),
  };
}

function withLetter(base: AppState, letter: Letter, now: Date, followUp?: string): AppState {
  const at = now.toISOString();
  const arrival = { id: `g-${letter.id}`, kind: 'letter', from: 'galpi', letterId: letter.id, at } as const;
  return {
    ...base,
    letters: [...base.letters, letter],
    galpiMessages: followUp
      ? [...base.galpiMessages, arrival, { id: `${arrival.id}-follow-up`, kind: 'text', from: 'galpi', text: followUp, followsLetterId: letter.id, at }]
      : [...base.galpiMessages, { id: `${arrival.id}-face`, kind: 'emoticon', from: 'galpi', expression: 'proud', at }, arrival],
  };
}

// 양쪽의 조건과 소개 근거를 먼저 확인하고, 선택된 사람의 공개용 예시 편지만 전달한다.
export function nextPreviewLetter(
  state: AppState & { signupProfile?: { photos?: string[] } | null }, now: Date, member: boolean, criteria?: IntroductionCriteria,
): Partial<AppState> | undefined {
  if (gathering(state) || !state.interview.completed || state.settings.pauseLetters || introductionsPausedForNoShow(state, now) || pinnedLetter(state.letters, now)) return;
  if (!remainingIntroductions(state.letters, now, member, state.connections)) return;
  const taste = state.privateLetterTaste;
  const preference = firstMeetingPreference(taste?.corrections[0]?.text);
  const criteriaFromFeedback = activeFeedbackCriteria(state, 'introduction');
  const decision = selectPreviewIntroduction(state, PROFILES, criteria, criteriaFromFeedback.map(f => f.criterion.key), preference);
  if (!decision) return;
  const id = decision.key;
  const feedback = criteriaFromFeedback.find(f => f.criterion.key === decision.appliedFeedback);
  const letter = createLetter({ id: 'next-' + id, sentAt: now, candidates: [STORY[id]], profiles: { [id]: PROFILES[id] } });
  const next = withLetter(state, letter, now,
    '편하게 읽어 보세요. 궁금한 점이 있으면 여기에서 이야기해도 좋아요.');
  return { letters: next.letters, galpiMessages: next.galpiMessages,
    ...(feedback && { meetings: useFeedbackCriterion(state.meetings, feedback.meeting, letter.id) }),
    ...(decision.appliedFirstMeeting && taste && { privateLetterTaste: { ...taste, appliedTo: {
      ...taste.appliedTo, [letter.id]: preference === 'quietConversation'
        ? '이번에는 첫 만남에 둘이 조용히 이야기할 수 있을지를 먼저 봤어요.'
        : '이번에는 첫 만남에 함께 걸으며 알아갈 수 있을지를 먼저 봤어요.',
    } } }) };
}

export const SCENARIOS: Record<ScenarioKey, (now: Date) => AppState> = {
  firstRun: now => ({
    ...emptyState(), firstRunDone: false, interview: { step: 0, completed: false },
    tasteCards: [{ id: 'first-taste', date: localDateKey(now), options: ['동네 책방 산책', '한강에서 피크닉'], picked: null }],
  }),

  waiting: (now) => settled(now),
  // 서로 다른 두 상대가 만남에 나오지 않았다고 알린 직후 — 소명할 수 있는 3일 (컨셉 v2 4.4)
  noShowNotice: now => ({ ...settled(now), noShowReports: [
    { partnerId: 'preview-partner-a', at: addDays(now, -40).toISOString() },
    { partnerId: 'preview-partner-b', at: new Date(now.getTime() - 3_600_000).toISOString() },
  ] }),
  // 첫 소개 준비가 끝나고 편지 없이 12일 — 기다림 알림과 구독자 기다림 보상 (컨셉 v2 3.5). 멤버십은 loadScenario가 붙인다
  longWait: now => {
    const base = settled(now);
    return { ...base, galpiMessages: [{ id: 'long-wait-ready', kind: 'firstIntroReady', from: 'galpi', at: addDays(now, -12).toISOString() },
      ...base.galpiMessages.filter(m => m.kind === 'text')] };
  },
  // 상대가 연속으로 세 번 넘긴 뒤 — 갈피가 먼저 "같이 다듬어 볼까요?" 묻는다 (컨셉 v2 3.5 ②)
  // 출시 전 모이는 기간 — 기본 대화를 마치고 소개가 열리기를 기다린다 (컨셉 v2 8장)
  gathering: now => {
    const base = settled(now);
    return { ...base, launch: { progress: 64, openedAt: null }, lightIntros: [],
      galpiMessages: [...base.galpiMessages.filter(m => m.kind === 'text'),
        { id: 'gathering-ready', kind: 'text', from: 'galpi', text: LAUNCH_READY_NOTE, at: now.toISOString() }] };
  },
  // 갈피가 대화에서 소식 질문 하나를 처음 묻는 자리 — 답한 뒤 소식에도 올릴지, 소식에 쓴 답도 갈피가 읽는다는 안내 (컨셉 v2 7장)
  newsAsk: now => {
    const base = settled(now);
    return { ...base, galpiMessages: [...base.galpiMessages.filter(m => m.kind === 'text'),
      { id: 'news-ask', kind: 'newsQuestion', from: 'galpi', questionId: 'weekend-together', askConsent: true, at: now.toISOString() }] };
  },
  passStreak: now => {
    const base = settled(now);
    const declined = (['a', 'b', 'a'] as const).map((id, i) => ({
      ...createLetter({ id: `declined-${i}`, sentAt: addDays(now, -(12 - i * 4)), candidates: [STORY[id]], profiles: { [id]: PROFILES[id] } }),
      status: 'partnerDeclined' as const, chosenCandidateId: STORY[id].id,
    }));
    return { ...base, letters: declined, galpiMessages: base.galpiMessages.filter(m => m.kind === 'text') };
  },
  firstIntroReady: now => {
    const earlier = new Date(now.getTime() - 60000).toISOString();
    const at = now.toISOString();
    return {
      ...emptyState(),
      galpiMessages: [
        { id: 'area-check', kind: 'meetingAreaCheck', from: 'galpi', areas: ['서울 마포구', '서울 서대문구'], confirmed: true, at: earlier },
        { id: 'walk-context', kind: 'text', from: 'me', text: '처음엔 마주 앉아 있는 것보다 같이 걸을 때 얘기가 잘 나와요.', at: earlier },
        { id: 'first-ready', kind: 'firstIntroReady', from: 'galpi', at },
        { id: 'walk-follow-up', kind: 'text', from: 'galpi', text: '나란히 걸으면 얘기를 꺼내기가 좀 더 편하군요. 그럴 때 떠오르는 산책길이 있어요?', at, asks: true },
      ],
    };
  },
  meetingAreaCheck: now => ({
    ...emptyState(),
    interview: { step: 1, completed: false },
    galpiMessages: [
      { id: 'area-context', kind: 'text', from: 'me', at: new Date(now.getTime() - 60000).toISOString(),
        text: '저는 마포나 서대문 쪽이 만나기 편해요.' },
      { id: 'area-check', kind: 'meetingAreaCheck', from: 'galpi', areas: ['서울 마포구', '서울 서대문구'],
        confirmed: false, at: now.toISOString() },
    ],
  }),
  trialEnded: now => {
    const base = settled(now);
    return { ...base, galpiMessages: base.galpiMessages.filter(m => m.kind === 'text') };
  },

  considering: (now) => ({ ...settled(now), considering: { hint: '지은 님처럼 걷는 걸 좋아하는 분이에요.' } }),

  interviewMidway: (now) => ({
    ...emptyState(),
    interview: { step: 5, completed: false },
    chapters: [{ id: 'ch1', title: '첫 장 — 요즘의 나', addedAt: addDays(now, -1).toISOString() }],
    galpiMessages: [
      { id: 'i1', kind: 'text', from: 'galpi', text: INTERVIEW_QUESTIONS[5], at: addDays(now, -1).toISOString() },
    ],
    galpiLastReadAt: addDays(now, -1).toISOString(),
  }),

  letterTwo: (now) =>
    withLetter(
      settled(now),
      createLetter({ id: 'L-two', sentAt: addDays(now, -1), candidates: [STORY.a, STORY.b], profiles: { a: PROFILES.a, b: PROFILES.b } }),
      now,
    ),

  letterOne: (now) => {
    const ready = SCENARIOS.firstIntroReady(addDays(now, -1));
    return withLetter(
      { ...ready, me: { ...ready.me, selfIntroduction: firstHomeIntroduction }, tickets: previewTickets(),
        ownLetterStories: { 'L-one': [
          { id: 'walk', state: 'suggested', text: '함께 걸을 때는 걸음을 맞추다 보면 자연스럽게 이야기가 풀리는 게 좋아요.' },
        ] } },
      createLetter({
        id: 'L-one', sentAt: now,
        candidates: [{ ...STORY.b, introductionReason: [
          '제가 소개해 드리고 싶은 도윤 님은 누군가 동네에 놀러 온다고 하면 휴대폰 지도부터 열어 본대요. 아직 못 가 본 국숫집도 있고, 벌써 세 번이나 다녀온 빵집도 있대요.',
          '쉬는 날이면 카메라를 들고 경의선숲길을 걷는다는 소개글을 읽고 도윤 님의 지도가 떠올랐어요. 한 분은 골목에서 사진에 담고 싶은 장면을 찾고, 한 분은 다시 들르고 싶은 가게를 기억해 두니까요. 같은 길을 걸어도 서로 다른 걸 발견하는 재미가 있겠어요.',
          '처음 만난다면 그 빵집에서 빵을 하나씩 골라 근처를 걸어 보면 어떨까요? 도윤 님에게 세 번이나 찾아간 이유를 물어봐도 좋고요. 마음에 드는 골목이 나오면 이번엔 카메라에 무엇을 담고 싶은지 들려줄 차례겠어요.',
        ].join('\n\n') }],
        profiles: { b: { ...PROFILES.b,
          why: '산책길에서 찍은 사진을 한 장 보여주면 어떤 얘기가 오갈까 생각해 봤어요. 도윤 님이라면 어디서 찍었는지 묻고, 그 근처에 자기가 좋아하는 가게가 있다고 얘기를 이을 것 같았어요. 첫 만남에 근사한 일정을 짜지 않아도 두 분이 각자 좋아하는 골목을 하나씩 걷다 보면 오후가 금방 가겠어요.' } },
      }),
      now,
      '나란히 걸을 때 이야기가 더 잘 나온다고 하셨죠. 이분과도 그렇게 대화를 시작하면 좋겠다는 생각이 들었어요.',
    );
  },

  meetingAndLetter: (now) => {
    const base = settled(now);
    const firstLetter: Letter = {
      ...createLetter({ id: 'L-met', sentAt: addDays(now, -9), candidates: [STORY.a], profiles: { a: PROFILES.a } }),
      status: 'connected',
    };
    return withLetter(
      {
        ...base,
        letters: [firstLetter],
        connections: [
          {
            id: 'c1',
            name: '민준',
            photoUri: null,
            letterId: 'L-met',
            ended: false,
            celebrated: true,
            messages: [
              { id: 'p1', from: 'them', text: '내일 약속 시간 확인했어요.', at: addDays(now, -2).toISOString() },
            ],
            lastReadAt: null,
          },
        ],
        meetings: [{ connectionId: 'c1', proposalId: 'first-cafe', date: addDays(now, -1).toISOString(),
          place: meetingPlaces[0].place, address: meetingPlaces[0].address, venueId: meetingPlaces[0].venueId, feedbackGiven: false }],
      },
      createLetter({ id: 'L-next', sentAt: now, candidates: [STORY.b], profiles: { b: PROFILES.b } }),
      now,
    );
  },

  connected: (now) => {
    const base = settled(now);
    const letter: Letter = {
      ...createLetter({ id: 'L-con', sentAt: addDays(now, -2), candidates: [STORY.a], profiles: { a: PROFILES.a } }),
      status: 'connected',
    };
    return {
      ...base,
      letters: [letter],
      connections: [
        { id: 'c1', name: '민준', photoUri: null, letterId: 'L-con', ended: false, celebrated: false, messages: [], lastReadAt: null },
      ],
      keepsakes: [
        { id: 'k1', kind: 'firstLetter', at: addDays(now, -1).toISOString() },
        { id: 'k2', kind: 'firstConnection', at: now.toISOString() },
      ],
    };
  },

  /** 대화가 성립한 뒤 내 말에 이틀째 답이 없는 대화와, 상대가 정중히 끝낸 대화 (컨셉 v2 4.1·4.2 ④) */
  quietChat: (now) => {
    const base = settled(now);
    const at = (days: number) => addDays(now, days).toISOString();
    const letter = (id: string, key: 'a' | 'b'): Letter => ({
      ...createLetter({ id, sentAt: addDays(now, -9), candidates: [STORY[key]], profiles: { [STORY[key].id]: PROFILES[key] } }),
      status: 'connected',
    });
    return {
      ...base,
      letters: [letter('L-quiet', 'a'), letter('L-polite', 'b')],
      connections: [
        { id: 'c1', name: '민준', photoUri: null, letterId: 'L-quiet', connectedAt: at(-6), ended: false, celebrated: true, lastReadAt: at(-2.5),
          messages: [
            { id: 'q1', from: 'me', text: '안녕하세요, 편지 잘 읽었어요.', at: at(-6) },
            { id: 'q2', from: 'them', text: '반가워요! 산책 좋아하신다고 들었어요.', at: at(-5.9) },
            { id: 'q3', from: 'me', text: '네, 주말마다 한강을 걸어요. 민준 님은 주말에 뭐 하세요?', at: at(-2.5) },
          ] },
        { id: 'c2', name: '도윤', photoUri: null, letterId: 'L-polite', connectedAt: at(-8), ended: true, endedAt: at(-1), endKind: 'them', celebrated: true, lastReadAt: at(-1),
          messages: [
            { id: 'p1', from: 'them', text: '안녕하세요!', at: at(-8) },
            { id: 'p2', from: 'me', text: '안녕하세요, 반가워요.', at: at(-7.9) },
          ] },
      ],
    };
  },
};
