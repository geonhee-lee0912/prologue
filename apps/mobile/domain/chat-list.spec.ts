import { describe, expect, it } from 'vitest';
import { buildChatList, firstGreetingText } from './chat-list';
import { emptyState } from './fixtures';
import { SCENARIOS } from '../mock/scenarios';
import type { AppState, Connection } from './types';

const now = new Date(2026, 9, 11, 9, 0);
const at = (min: number) => new Date(now.getTime() + min * 60_000).toISOString();
const conn = (over: Partial<Connection>): Connection => ({
  id: 'c1',
  name: '민준',
  photoUri: 'minjun.jpg',
  letterId: 'L1',
  ended: false,
  celebrated: true,
  messages: [],
  lastReadAt: null,
  ...over,
});

describe('대화 목록', () => {
  it('갈피의 첫 줄과 안 읽은 메시지 수가 보인다', () => {
    const st: AppState = {
      ...emptyState(),
      galpiMessages: [{ id: 'g1', kind: 'text', from: 'galpi', text: '안녕하세요\n반가워요', at: at(0) }],
    };
    const list = buildChatList(st);
    expect(list.galpi).toEqual({ preview: '안녕하세요', unreadCount: 1 });
  });

  it('읽은 뒤에는 안 읽은 개수가 0이다', () => {
    const st: AppState = {
      ...emptyState(),
      galpiMessages: [{ id: 'g1', kind: 'text', from: 'galpi', text: '안녕하세요', at: at(0) }],
      galpiLastReadAt: at(1),
    };
    expect(buildChatList(st).galpi.unreadCount).toBe(0);
  });

  it('내가 보낸 말은 새 말로 치지 않는다', () => {
    const st: AppState = {
      ...emptyState(),
      galpiMessages: [{ id: 'g1', kind: 'text', from: 'me', text: '응', at: at(0) }],
    };
    expect(buildChatList(st).galpi.unreadCount).toBe(0);
  });

  it('편지는 미리보기에 편지라고만', () => {
    const st: AppState = {
      ...emptyState(),
      galpiMessages: [{ id: 'g1', kind: 'letter', from: 'galpi', letterId: 'L1', at: at(0) }],
    };
    expect(buildChatList(st).galpi.preview).toBe('소개 편지');
  });

  it('다른 말이 뒤따라도 아직 읽지 않은 새 편지는 엽서로 바로 연결한다', () => {
    const state = SCENARIOS.letterOne(new Date());
    const arrival = state.galpiMessages.find(m => m.kind === 'letter')!;
    state.galpiMessages.push({ id: 'later', kind: 'text', from: 'galpi', text: '반가워요', at: new Date().toISOString() });
    expect(buildChatList(state).galpi).toMatchObject({ event: 'letter', focusMessageId: arrival.id });
    state.galpiReadIds = [arrival.id];
    expect(buildChatList(state).galpi.preview).toBe('반가워요');
  });

  it('사람 대화는 최근 순, 안 읽은 수는 나에게만 센다', () => {
    const st: AppState = {
      ...emptyState(),
      connections: [
        conn({ id: 'c1', name: '민준', messages: [{ id: 'm1', from: 'them', text: '반가워요', at: at(1) }] }),
        conn({
          id: 'c2',
          name: '도윤',
          lastReadAt: at(0),
          messages: [
            { id: 'm2', from: 'them', text: '토요일 괜찮으세요?', at: at(2) },
            { id: 'm3', from: 'them', text: '3시는 어때요?', at: at(3) },
            { id: 'm4', from: 'me', text: '좋아요', at: at(4) },
          ],
        }),
      ],
    };
    const list = buildChatList(st);
    expect(list.active.map((r) => r.id)).toEqual(['c2', 'c1']);
    expect(list.active[0]).toMatchObject({ unreadCount: 2, preview: '좋아요' });
    expect(list.active[1].unreadCount).toBe(1);
  });

  it('끝난 연결은 지난 대화로, 사진 없이', () => {
    const st: AppState = { ...emptyState(), connections: [conn({ ended: true })] };
    const list = buildChatList(st);
    expect(list.active).toHaveLength(0);
    expect(list.past).toEqual([{ id: 'c1', name: '민준' }]);
    expect(JSON.stringify(list.past)).not.toContain('jpg');
  });

  it('메시지가 없는 연결의 미리보기는 재촉하지 않는다', () => {
    const st: AppState = { ...emptyState(), connections: [conn({})] };
    expect(buildChatList(st).active[0].preview).toBe('서로 이야기 나눠 보기로 했어요');
  });

  it('방이 열리면 연결 시각으로 정렬하고 상대의 첫 메시지만 안 읽은 수에 더한다', () => {
    const old = conn({ messages: [{ id: 'old', from: 'me', text: '반가워요', at: at(1) }] });
    const fresh = conn({ id: 'c2', connectedAt: at(2) });
    const state = { ...emptyState(), connections: [old, fresh] };
    expect(buildChatList(state).active[0]).toMatchObject({ id: 'c2', lastAt: at(2), unreadCount: 0 });
    const reply = { id: 'new', from: 'them' as const, text: '안녕하세요', at: at(3) };
    expect(buildChatList({ ...state, connections: [old, { ...fresh, messages: [reply] }] }).active[0])
      .toMatchObject({ id: 'c2', lastAt: at(3), preview: '안녕하세요', unreadCount: 1 });
  });
});

describe('firstGreetingText — 첫 홈에 펼쳐 보일 갈피의 첫인사', () => {
  const text = (id: string, t: string, from: 'galpi' | 'me' = 'galpi', min = 0) =>
    ({ id, kind: 'text' as const, from, text: t, at: at(min) });
  const wave = { id: 'w', kind: 'emoticon' as const, from: 'galpi' as const, expression: 'wave' as const, at: at(0) };
  const home = (galpiMessages: AppState['galpiMessages'], over: Partial<AppState> = {}) =>
    ({ ...emptyState(), firstRunDone: true, galpiMessages, ...over });

  it('joins the server greeting lines into one card', () => {
    expect(firstGreetingText(home([wave, text('a', '안녕하세요', 'galpi', 1), text('b', '가볍게 시작해 볼까요?', 'galpi', 2)])))
      .toBe('안녕하세요\n\n가볍게 시작해 볼까요?');
  });
  it('keeps the single example greeting as it is', () => {
    expect(firstGreetingText(home([wave, text('a', '안녕하세요\n\n반가워요', 'galpi', 1)]))).toBe('안녕하세요\n\n반가워요');
  });
  it('is gone once I have replied', () => {
    expect(firstGreetingText(home([text('a', '안녕하세요'), text('m', '네', 'me', 1)]))).toBeNull();
  });
  it('is gone when galpi has sent something other than text', () => {
    expect(firstGreetingText(home([text('a', '안녕하세요'), { id: 'r', kind: 'firstIntroReady', from: 'galpi', at: at(1) } as AppState['galpiMessages'][number]]))).toBeNull();
  });
  it('is gone with a connection or before the first run', () => {
    expect(firstGreetingText(home([text('a', '안녕하세요')], { connections: [conn({})] }))).toBeNull();
    expect(firstGreetingText(home([text('a', '안녕하세요')], { firstRunDone: false }))).toBeNull();
  });
  it('is null with no greeting yet', () => {
    expect(firstGreetingText(home([]))).toBeNull();
  });
});

describe('서버의 만날 지역 확인 카드 (소개 준비 연결 설계)', () => {
  const area = (answeredKey: string | null) => ({ id: 'a1', kind: 'text' as const, from: 'galpi' as const, text: '지역을 골라 주세요', at: at(0),
    quickReply: { type: 'meeting_area' as const, options: [{ key: 'confirm', label: '이 지역이 좋아요' }], answeredKey } });

  it('답하지 않은 서버 지역 카드가 있으면 홈 갈피 줄이 확인을 묻는다', () => {
    const list = buildChatList({ ...emptyState(), galpiMessages: [area(null), { id: 'm1', kind: 'text', from: 'me', text: '다른 얘기', at: at(1) }] });
    expect(list.galpi).toMatchObject({ preview: '소개 전에 확인할 내용이 있어요', event: 'choice', focusMessageId: 'a1' });
  });

  it('답했으면 묻지 않는다', () => {
    const list = buildChatList({ ...emptyState(), galpiMessages: [area('confirm')] });
    expect(list.galpi.event).toBeUndefined();
  });
});
