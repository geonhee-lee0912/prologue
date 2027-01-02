import type { IntroductionStandingDto, LetterDto, LettersDto } from '@prologue/shared';
import { describe, expect, it, vi } from 'vitest';
import { answerLetterOn, blockLetterOn, blockServerRoomLetterOn, changeOwnStoryOn, refreshServerLetters, sendNoShowAppealOn, setLeadWithStoryOn, setLetterPauseOn, shareLetterOn, withdrawLetterOn, type LetterSyncDeps } from '../lib/letters-sync';

vi.mock('../lib/auth-storage', () => ({ authStorage: {} }));
vi.mock('../state/app-store', () => ({ useAppStore: { getState: () => ({}) } }));

const dto: LetterDto = {
  id: 'L1', status: 'open', sentAt: '2026-12-21T05:00:00.000Z', expiresAt: '2026-12-24T05:00:00.000Z', why: '이유', offPreference: null,
  mySharing: true, partnerSharing: false, myAnswer: null, myStories: [], partner: null,
};
const list: LettersDto = { letters: [dto], paused: true };

function deps(serverLetters: boolean, overrides: Partial<LetterSyncDeps> = {}) {
  const calls: string[] = [];
  const state = {
    serverLetters,
    allowProfileSharing: (id: string) => calls.push('mock:share:' + id),
    withdrawProfileSharing: (id: string) => calls.push('mock:withdraw:' + id),
    answerLetter: (id: string, answer: string, options?: { reason?: string; ticketId?: string }) =>
      calls.push(`mock:answer:${id}:${answer}:${options?.reason ?? ''}:${options?.ticketId ?? ''}`),
    changeOwnLetterStory: (id: string, storyId: string | null) => calls.push(`mock:story:${id}:${storyId}`),
    setSetting: (key: string, value: boolean) => calls.push(`mock:setting:${key}:${value}`),
    blockIntroduction: (target: { letterId?: string }) => calls.push('local:block:' + target.letterId),
    showServerLetters: (value: LettersDto) => calls.push('show:all:' + value.letters.length),
    showServerLetter: (value: LetterDto) => calls.push('show:one:' + value.id),
    showServerPause: (paused: boolean) => calls.push('show:pause:' + paused),
    submitNoShowAppeal: (text: string) => { calls.push('mock:appeal:' + text); return true; },
    showServerStanding: (value: IntroductionStandingDto) => calls.push('show:standing:' + value.noShow?.stage),
    showServerLead: (on: boolean) => calls.push('show:lead:' + on),
  };
  const d: LetterSyncDeps = {
    state: () => state,
    usesServer: async () => serverLetters,
    currentAccount: async () => 'A',
    list: async () => { calls.push('server:list'); return { kind: 'ok', value: list }; },
    share: async (id) => { calls.push('server:share:' + id); return { kind: 'ok', value: dto }; },
    story: async (id, storyId, change) => { calls.push(`server:story:${id}:${storyId}:${change.kind}`); return { kind: 'ok', value: dto }; },
    answer: async (id, input) => { calls.push(`server:answer:${id}:${input.answer}:${'reason' in input ? input.reason ?? '' : ''}`); return { kind: 'ok', value: dto }; },
    block: async (id) => { calls.push('server:block:' + id); return { kind: 'ok', value: dto }; },
    pause: async (paused) => { calls.push('server:pause:' + paused); return { kind: 'ok', value: { paused } }; },
    appeal: async (text) => { calls.push('server:appeal:' + text); return { kind: 'ok', value: { slowedUntil: null, noShow: { stage: 'reviewing' }, leadWithStory: false } }; },
    lead: async (on) => { calls.push('server:lead:' + on); return { kind: 'ok', value: { leadWithStory: on } }; },
    newStoryId: () => 'n1',
    ...overrides,
  };
  return { d, calls };
}

describe('예시 계정 — 지금 동작 그대로', () => {
  it('편지 동작은 앱 안에서 처리하고 서버를 부르지 않는다', async () => {
    const { d, calls } = deps(false);
    await shareLetterOn('L1', d);
    await withdrawLetterOn('L1', d);
    await answerLetterOn('L1', 'accept', { ticketId: 't1' }, d);
    await changeOwnStoryOn('L1', null, { kind: 'approve', text: '글' }, d);
    await setLetterPauseOn(true, d);
    await refreshServerLetters(d);
    expect(calls).toEqual(['mock:share:L1', 'mock:withdraw:L1', 'mock:answer:L1:accept::t1', 'mock:story:L1:null', 'mock:setting:pauseLetters:true']);
  });
});

describe('서버 계정', () => {
  it('편지 목록을 받아 놓는다', async () => {
    const { d, calls } = deps(true);
    await refreshServerLetters(d);
    expect(calls).toEqual(['server:list', 'show:all:1']);
  });

  it('공개 허락·수락·넘기기는 서버를 부르고 돌아온 편지로 바꾼다 — 연결권을 고르지 않는다', async () => {
    const { d, calls } = deps(true);
    expect(await shareLetterOn('L1', d)).toBe('ok');
    expect(await answerLetterOn('L1', 'accept', { ticketId: 't1' }, d)).toBe('ok');
    expect(await answerLetterOn('L1', 'pass', { reason: '거리가 멀어요' }, d)).toBe('ok');
    expect(calls).toEqual(['server:share:L1', 'show:one:L1', 'server:answer:L1:accept:', 'show:one:L1', 'server:answer:L1:pass:거리가 멀어요', 'show:one:L1']);
  });

  it('공개 허락을 거두면 이유 없이 넘긴다', async () => {
    const { d, calls } = deps(true);
    await withdrawLetterOn('L1', d);
    expect(calls).toEqual(['server:answer:L1:pass:', 'show:one:L1']);
  });

  it('새 이야기는 새 번호로 서버에 보낸다', async () => {
    const { d, calls } = deps(true);
    await changeOwnStoryOn('L1', null, { kind: 'approve', text: '글' }, d);
    await changeOwnStoryOn('L1', 's1', { kind: 'omit' }, d);
    expect(calls).toEqual(['server:story:L1:n1:approve', 'show:one:L1', 'server:story:L1:s1:omit', 'show:one:L1']);
  });

  it('소개 쉬기는 서버에 저장한 뒤 화면에 둔다', async () => {
    const { d, calls } = deps(true);
    await setLetterPauseOn(true, d);
    expect(calls).toEqual(['server:pause:true', 'show:pause:true']);
  });

  it('실패하면 이유를 돌려주고 서버의 지금 편지를 다시 받는다', async () => {
    const { d, calls } = deps(true, { answer: async () => ({ kind: 'failed', reason: 'failed' }) });
    expect(await answerLetterOn('L1', 'accept', {}, d)).toBe('failed');
    expect(calls).toEqual(['server:list', 'show:all:1']);
  });

  it('로그인이 풀렸으면 다시 받지 않는다', async () => {
    const { d, calls } = deps(true, { share: async () => ({ kind: 'failed', reason: 'login' }) });
    expect(await shareLetterOn('L1', d)).toBe('login');
    expect(calls).toEqual([]);
  });

  it('편지를 받는 사이 계정이 바뀌거나 로그아웃하면 받은 편지를 버린다', async () => {
    for (const after of ['B', null]) {
      const accounts = ['A', after];
      const { d, calls } = deps(true, { currentAccount: async () => accounts.shift() ?? after });
      await refreshServerLetters(d);
      expect(calls).toEqual(['server:list']);
    }
  });

  it('편지 동작 사이 계정이 바뀌면 돌아온 편지를 버린다', async () => {
    const accounts = ['A', 'B'];
    const { d, calls } = deps(true, { currentAccount: async () => accounts.shift() ?? 'B' });
    expect(await shareLetterOn('L1', d)).toBe('login');
    expect(calls).toEqual(['server:share:L1']);
  });

  it('먼저 시작한 받기가 더 새 결과보다 늦게 오면 버린다', async () => {
    let finishList: () => void = () => {};
    const { d, calls } = deps(true);
    const slow: LetterSyncDeps = { ...d, list: () => new Promise(resolve => { finishList = () => resolve({ kind: 'ok', value: list }); }) };
    const first = refreshServerLetters(slow);
    await new Promise(r => setTimeout(r, 0));
    await shareLetterOn('L1', d);
    finishList();
    await first;
    expect(calls).toEqual(['server:share:L1', 'show:one:L1']);
  });

  it('소개 쉬기를 저장하는 사이 계정이 바뀌면 화면에 두지 않는다', async () => {
    const accounts = ['A', 'B'];
    const { d, calls } = deps(true, { currentAccount: async () => accounts.shift() ?? 'B' });
    expect(await setLetterPauseOn(true, d)).toBe('login');
    expect(calls).toEqual(['server:pause:true']);
  });

  it('편지 상대 차단은 서버에 남긴 뒤 이 기기에도 차단으로 둔다', async () => {
    const { d, calls } = deps(true);
    expect(await blockLetterOn('L1', d)).toBe('ok');
    expect(calls).toEqual(['server:block:L1', 'local:block:L1', 'show:one:L1']);
  });

  it('차단을 서버에 남기지 못하면 이 기기에서도 차단하지 않고 이유를 돌려준다', async () => {
    const { d, calls } = deps(true, { block: async () => ({ kind: 'failed', reason: 'failed' }) });
    expect(await blockLetterOn('L1', d)).toBe('failed');
    expect(calls).toEqual(['server:list', 'show:all:1']);
  });
});

describe('서버 대화방에서 한 차단', () => {
  it('편지 목록을 아직 못 받았어도 서버에 남긴다 — 대화 탭으로 바로 들어와 차단해도 상대가 계속 보낼 수 없게 (Codex 리뷰 12-21)', async () => {
    const { d, calls } = deps(false);
    expect(await blockServerRoomLetterOn('L1', d)).toBe('ok');
    expect(calls).toEqual(['server:block:L1', 'local:block:L1', 'show:one:L1']);
  });

  it('서버에 남기지 못하면 이 기기에서도 차단하지 않는다', async () => {
    const { d, calls } = deps(false, { block: async () => ({ kind: 'failed', reason: 'failed' }) });
    expect(await blockServerRoomLetterOn('L1', d)).toBe('failed');
    expect(calls).not.toContain('local:block:L1');
  });
});

describe('예시 계정의 차단', () => {
  it('앱 안에서만 차단한다', async () => {
    const { d, calls } = deps(false);
    expect(await blockLetterOn('L1', d)).toBe('ok');
    expect(calls).toEqual(['local:block:L1']);
  });
});

describe('사정 보내기와 이야기 먼저 (무시·노쇼·기다림 설계 9장)', () => {
  it('예시 계정은 앱 안에서, 서버 계정은 서버에 보낸 뒤 화면에 둔다', async () => {
    const mock = deps(false);
    expect(await sendNoShowAppealOn('사정', mock.d)).toBe('ok');
    expect(await setLeadWithStoryOn(true, mock.d)).toBe('ok');
    expect(mock.calls).toEqual(['mock:appeal:사정', 'mock:setting:leadWithStory:true']);
    const server = deps(true);
    expect(await sendNoShowAppealOn('사정', server.d)).toBe('ok');
    expect(await setLeadWithStoryOn(true, server.d)).toBe('ok');
    expect(server.calls).toEqual(['server:appeal:사정', 'show:standing:reviewing', 'server:lead:true', 'show:lead:true']);
  });

  it('사정을 보내지 못하면 이유를 돌려주고 지금 상태를 다시 받는다', async () => {
    const { d, calls } = deps(true, { appeal: async () => ({ kind: 'failed', reason: 'failed' }) });
    expect(await sendNoShowAppealOn('사정', d)).toBe('failed');
    expect(calls).toEqual(['server:list', 'show:all:1']);
  });

  it('기다리는 사이 계정이 바뀌면 돌아온 상태를 버린다', async () => {
    for (const run of [(d: LetterSyncDeps) => sendNoShowAppealOn('사정', d), (d: LetterSyncDeps) => setLeadWithStoryOn(true, d)]) {
      const accounts = ['A', 'B'];
      const { d, calls } = deps(true, { currentAccount: async () => accounts.shift() ?? 'B' });
      expect(await run(d)).toBe('login');
      expect(calls.some(c => c.startsWith('show:'))).toBe(false);
    }
  });

  it('먼저 떠난 목록이 늦게 와도 방금 바꾼 것을 덮지 않고, 버린 목록은 다시 받는다', async () => {
    let release!: () => void;
    const gate = new Promise<void>(r => { release = r; });
    let asked = 0;
    const { d, calls } = deps(true, { list: async () => { if (++asked === 1) await gate; return { kind: 'ok', value: list }; } });
    const refresh = refreshServerLetters(d);
    await setLeadWithStoryOn(true, d);
    release();
    await refresh;
    await new Promise(r => setTimeout(r));
    expect(calls).toEqual(['server:lead:true', 'show:lead:true', 'show:all:1']);
    // 받는 중인 목록이 없었으면 다시 받지 않는다
    await setLeadWithStoryOn(false, d);
    await new Promise(r => setTimeout(r));
    expect(asked).toBe(2);
  });
});
