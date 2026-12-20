/**
 * 대화 탭 목록 — 앱 IA 6장
 *
 * - 갈피가 보낸 안 읽은 메시지 수는 내 목록에 표시한다.
 * - 사람은 서로 수락한 분만. 안 읽은 수는 나에게만 보인다. 상대 쪽 읽음 표시는 없다
 * - 끝난 연결은 "지난 대화"로, 사진 없이 이름만 (하드룰 1)
 */
import type { AppState, GalpiMessage } from './types';
import { letterCardView } from './letters';
import { unreadGalpiMessages, visibleGalpiMessages } from './galpi-read';
import { openServerAreaCard } from './galpi-quick-reply';

export interface GalpiRow {
  preview: string;
  unreadCount: number;
  event?: 'choice' | 'letter';
  focusMessageId?: string;
}

export interface PersonRow {
  id: string;
  name: string;
  photoUri: string | null;
  preview: string;
  unreadCount: number;
  lastAt: string | null;
}

export interface PastRow {
  id: string;
  name: string;
}

export interface ChatList {
  galpi: GalpiRow;
  active: PersonRow[];
  past: PastRow[];
}

export function galpiPreview(message: GalpiMessage | undefined): string {
  if (!message) return '갈피와 이야기를 시작해 보세요';
  switch (message.kind) {
    case 'text':
      return message.text.split('\n', 1)[0];
    case 'emoticon':
      return '(이모티콘)';
    case 'meetingFollowup':
      return '만남 뒤 나눈 이야기';
    case 'letter':
      return '소개 편지';
    case 'profileShared':
      return '두 분의 프로필이 공개됐어요';
    case 'meetingAreaCheck':
      return message.confirmed ? '만날 지역을 확인했어요' : '소개 전에 확인할 내용이 있어요';
    case 'firstIntroReady':
      return '첫 소개 준비가 끝났어요';
    case 'lightIntroInvite':
      return '가볍게 볼 분이 있어요';
    case 'passHelp':
      return '같이 다듬어 볼까요?';
    case 'newsQuestion':
      return message.answer ? '소식 질문에 답했어요' : '오늘의 소식 질문이 있어요';
    case 'waitingNote':
      return '요즘 편지가 뜸했죠';
    case 'subscriptionOffer':
      return message.offer === 'trial' ? '7일 체험이 있어요' : '체험이 내일 끝나요';
  }
}

export function buildChatList(state: AppState): ChatList {
  const timeline = visibleGalpiMessages(state);
  const last = timeline.at(-1);
  const unread = unreadGalpiMessages(state);
  const unreadCount = unread.length;

  const active: PersonRow[] = state.connections
    .filter((c) => !c.ended)
    .map((c) => {
      const lastMessage = c.messages[c.messages.length - 1];
      return {
        id: c.id,
        name: c.name,
        photoUri: c.photoUri,
        preview: lastMessage ? lastMessage.text : '서로 이야기 나눠 보기로 했어요',
        unreadCount: c.messages.filter((m) => m.from === 'them' && (c.lastReadAt === null || m.at > c.lastReadAt)).length,
        lastAt: lastMessage?.at ?? c.connectedAt ?? null,
      };
    })
    .sort((a, b) => (b.lastAt ?? '').localeCompare(a.lastAt ?? ''));

  const past: PastRow[] = state.connections.filter((c) => c.ended && !c.blockedByMe).map((c) => ({ id: c.id, name: c.name }));

  const galpi: GalpiRow = { preview: galpiPreview(last), unreadCount };
  const previous = timeline.at(-2);
  const latest = last?.kind === 'text' && previous?.kind === 'letter' && last.followsLetterId === previous.letterId
    ? previous : last;
  // 새 인사가 뒤따라도 아직 읽지 않은 편지의 입구는 원래 엽서를 가리킨다.
  const arrival = unread.find(m => m.kind === 'letter' && state.letters.some(l => l.id === m.letterId
    && !l.openedByMe && (l.status === 'open' || l.status === 'choosing') && Date.parse(l.expiresAt) > Date.now()));
  const letterMessage = arrival ?? latest;
  if (letterMessage?.kind === 'letter' || letterMessage?.kind === 'profileShared') {
    const letter = state.letters.find(l => l.id === letterMessage.letterId);
    if (letter) {
      const ended = state.connections.some(c => c.letterId === letter.id && c.ended);
      const view = letterCardView(letter, new Date(), ended);
      galpi.preview = view.text;
      if (view.kind === 'card') {
        if (!letter.openedByMe && (letter.status === 'open' || letter.status === 'choosing')) {
          galpi.event = 'letter';
          galpi.preview = state.letters[0]?.id === letter.id ? '첫 소개 편지가 왔어요' : '새 소개 편지가 도착했어요';
          galpi.focusMessageId = letterMessage.id;
        } else if (letter.status === 'choosing' || letter.status === 'open' || letter.status === 'profileOpen') {
          galpi.event = 'choice';
          galpi.preview = letter.status === 'choosing' ? '어느 이야기를 먼저 들어볼까요?'
            : letter.status === 'open' ? '프로필을 서로 공개할까요?' : '이분과 대화를 시작할까요?';
          if (letterMessage.kind === 'profileShared') {
            galpi.preview = galpiPreview(letterMessage);
            galpi.focusMessageId = letterMessage.id;
          }
        }
      }
    }
  }
  const check = state.galpiMessages.find(m => m.kind === 'meetingAreaCheck' && !m.confirmed) ?? openServerAreaCard(state.galpiMessages);
  if (check && !galpi.event) {
    galpi.preview = check.kind === 'meetingAreaCheck' ? galpiPreview(check) : '소개 전에 확인할 내용이 있어요';
    galpi.event = 'choice';
    galpi.focusMessageId = check.id;
  }
  if (!galpi.event && !state.letters.length) {
    const ready = unread.find(m => m.kind === 'firstIntroReady');
    if (ready) {
      galpi.preview = state.settings.pauseLetters ? '지금은 소개를 쉬고 있어요' : '첫 편지를 기다리고 있어요';
      galpi.focusMessageId = ready.id;
    }
  }
  return { galpi, active, past };
}

/**
 * 첫 홈에 펼쳐 보일 갈피의 첫인사 — 아직 답하지 않았고 연결된 사람도 없을 때, 갈피의 글 말들을 한 카드로 잇는다.
 * 서버는 첫인사를 여러 말풍선으로, 앱 안의 예시는 한 말풍선으로 보낸다. 손 흔드는 표정은 세지 않는다
 */
export function firstGreetingText(state: Pick<AppState, 'firstRunDone' | 'connections' | 'galpiMessages'>): string | null {
  if (!state.firstRunDone || state.connections.length) return null;
  const rows = state.galpiMessages.filter(message => message.kind !== 'emoticon');
  if (!rows.length || rows.some(message => message.from !== 'galpi' || message.kind !== 'text')) return null;
  return rows.map(message => message.kind === 'text' ? message.text : '').join('\n\n');
}
