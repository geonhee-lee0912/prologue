import { ErrorCode, type LetterDto, type LettersDto } from '@prologue/shared';
import { describe, expect, it, vi } from 'vitest';
import { ApiError } from '../lib/api';
import { fromServer } from '../lib/galpi-server';
import { answerServerLetter, blockServerLetter, changeServerLetterStory, fetchServerLetters, appealServerNoShow, leadServerStory, pauseServerLetters, shareServerLetter } from '../lib/letters-server';

vi.mock('../lib/auth-storage', () => ({ authStorage: {} }));

const letter: LetterDto = {
  id: 'L1', status: 'open', sentAt: '2026-12-21T05:00:00.000Z', expiresAt: '2026-12-24T05:00:00.000Z', why: '이유', offPreference: null,
  mySharing: true, partnerSharing: false, myAnswer: null, myStories: [], partner: null,
};
const list: LettersDto = { letters: [letter], paused: false };

const standing = { slowedUntil: null, noShow: { stage: 'reviewing' as const }, leadWithStory: false };

function deps(token: string | null = 'token') {
  return {
    getAccessToken: vi.fn(async () => token),
    list: vi.fn(async () => list),
    share: vi.fn(async () => letter),
    story: vi.fn(async () => letter),
    answer: vi.fn(async () => letter),
    block: vi.fn(async () => letter),
    pause: vi.fn(async (_t: string, paused: boolean) => ({ paused })),
    appeal: vi.fn(async () => standing),
    lead: vi.fn(async (_t: string, on: boolean) => ({ leadWithStory: on })),
  };
}

describe('편지 서버 연결', () => {
  it('토큰이 없으면 서버를 부르지 않는다', async () => {
    const d = deps(null);
    expect(await fetchServerLetters(d)).toEqual({ kind: 'failed', reason: 'login' });
    expect(d.list).not.toHaveBeenCalled();
  });

  it('목록·공개 허락·내 이야기·답·쉬기를 서버에 보낸다', async () => {
    const d = deps();
    expect(await fetchServerLetters(d)).toEqual({ kind: 'ok', value: list });
    expect(await shareServerLetter('L1', d)).toEqual({ kind: 'ok', value: letter });
    expect(d.share).toHaveBeenCalledWith('token', 'L1');
    await changeServerLetterStory('L1', 's1', { kind: 'approve', text: '글' }, d);
    expect(d.story).toHaveBeenCalledWith('token', 'L1', 's1', { kind: 'approve', text: '글' });
    await answerServerLetter('L1', { answer: 'pass', reason: '이유' }, d);
    expect(d.answer).toHaveBeenCalledWith('token', 'L1', { answer: 'pass', reason: '이유' });
    expect(await pauseServerLetters(true, d)).toEqual({ kind: 'ok', value: { paused: true } });
  });

  it('사정과 이야기 먼저를 서버에 보낸다', async () => {
    const d = deps();
    expect(await appealServerNoShow('사정', d)).toEqual({ kind: 'ok', value: standing });
    expect(d.appeal).toHaveBeenCalledWith('token', '사정');
    expect(await leadServerStory(true, d)).toEqual({ kind: 'ok', value: { leadWithStory: true } });
  });

  it('편지 상대 차단은 편지 번호로 보낸다 — 상대의 내부 ID 는 앱에 없다', async () => {
    const d = deps();
    expect(await blockServerLetter('L1', d)).toEqual({ kind: 'ok', value: letter });
    expect(d.block).toHaveBeenCalledWith('token', 'L1');
  });

  it('실패는 던지지 않고 이유로 돌려준다', async () => {
    const d = { ...deps(), answer: vi.fn(async () => { throw new ApiError(ErrorCode.ACCOUNT_SUSPENDED, '제한', 403); }) };
    expect(await answerServerLetter('L1', { answer: 'accept' }, d)).toEqual({ kind: 'failed', reason: 'blocked' });
    const gone = { ...deps(), share: vi.fn(async () => { throw new TypeError('network'); }) };
    expect(await shareServerLetter('L1', gone)).toEqual({ kind: 'failed', reason: 'failed' });
  });
});

describe('갈피 대화의 편지 카드', () => {
  it('서버의 편지 줄은 편지 카드가 된다', () => {
    expect(fromServer({ id: 'm9', from: 'galpi', kind: 'letter', letterId: 'L1', at: '2026-12-21T05:00:00.000Z' }))
      .toEqual({ id: 'm9', kind: 'letter', from: 'galpi', letterId: 'L1', at: '2026-12-21T05:00:00.000Z' });
  });

  it('편지 ID 가 없는 편지 줄은 버린다', () => {
    expect(fromServer({ id: 'm9', from: 'galpi', kind: 'letter', at: '2026-12-21T05:00:00.000Z' })).toBeNull();
  });
});
