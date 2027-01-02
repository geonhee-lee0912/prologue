import type { LetterDto } from '@prologue/shared';
import { describe, expect, it } from 'vitest';
import { letterFromServer, mergeServerLetter, mergeServerLetters, ownStoriesFromServer, SERVER_PARTNER, withPhotoBase } from './letters-server';
import { revealedProfile } from './letters';
import type { AppState, Letter } from './types';

const base: LetterDto = {
  id: 'L1',
  status: 'open',
  sentAt: '2026-12-21T05:00:00.000Z',
  expiresAt: '2026-12-24T05:00:00.000Z',
  why: '두 분 다 천천히 걷는 주말을 좋아해요.',
  offPreference: null,
  mySharing: false,
  partnerSharing: false,
  myAnswer: null,
  myStories: [{ id: 's1', text: '주말마다 빵을 구워요', state: 'suggested' }],
  partner: null,
};

const partner = {
  name: '민준',
  age: 33,
  area: '서울 성동',
  photoUrls: ['https://p/1', 'https://p/2'],
  practical: ['흡연: 비흡연'],
  badges: ['신원 인증'],
  allowedConditions: ['주거 형태: 자가'],
  stories: ['한강을 자주 걸어요'],
};

const status = (over: Partial<LetterDto>) => letterFromServer({ ...base, ...over }).status;

describe('서버 편지 → 앱 편지', () => {
  it('한 쌍 편지라 후보는 한 명이고 이미 골라져 있다. 소개 이유가 첫 편지다', () => {
    const letter = letterFromServer(base);
    expect(letter.candidates).toEqual([{ id: SERVER_PARTNER, storyLine: '', introductionReason: base.why }]);
    expect(letter.chosenCandidateId).toBe(SERVER_PARTNER);
    expect(letter.expiresAt).toBe(base.expiresAt);
    expect(letter.sentAt).toBe(base.sentAt);
  });

  it('선호에서 벗어난 점은 소개 이유 다음 단락으로 받는 사람에게 보인다', () => {
    const letter = letterFromServer({ ...base, offPreference: '생활권이 조금 멀어요.' });
    expect(letter.candidates[0].introductionReason).toBe(`${base.why}\n\n생활권이 조금 멀어요.`);
  });

  it('둘 다 허락 전: 아무도 안 했으면 open, 내가 했으면 sharingRequested, 상대만 했으면 open 에 상대 허락 표시', () => {
    expect(status({})).toBe('open');
    expect(status({ mySharing: true })).toBe('sharingRequested');
    const theirs = letterFromServer({ ...base, partnerSharing: true });
    expect(theirs.status).toBe('open');
    expect(theirs.otherAgreedToShare).toBe(true);
  });

  it('둘 다 허락하면 profileOpen 과 상대 프로필', () => {
    const letter = letterFromServer({ ...base, mySharing: true, partnerSharing: true, partner });
    expect(letter.status).toBe('profileOpen');
    expect(revealedProfile(letter)).toEqual({
      name: '민준',
      photoUri: 'https://p/1',
      additionalPhotoUris: ['https://p/2'],
      age: 33,
      area: '서울 성동',
      practical: ['흡연: 비흡연'],
      badges: ['신원 인증'],
      allowedConditions: ['주거 형태: 자가'],
      approvedStoryParagraphs: ['한강을 자주 걸어요'],
      why: base.why,
    });
  });

  it('상대가 이야기를 먼저 보여 주기로 했으면 편지에 담는다', () => {
    const open = { ...base, mySharing: true, partnerSharing: true };
    expect(letterFromServer({ ...open, partner: { ...partner, leadWithStory: true } }).profiles[SERVER_PARTNER].leadWithStory).toBe(true);
    expect(letterFromServer({ ...open, partner: { ...partner, leadWithStory: false } }).profiles[SERVER_PARTNER]).not.toHaveProperty('leadWithStory');
  });

  it('내가 수락하고 상대 답 전이면 acceptedWaiting, 서로 수락하면 connected', () => {
    expect(status({ mySharing: true, partnerSharing: true, partner, myAnswer: 'accept' })).toBe('acceptedWaiting');
    expect(status({ status: 'connected', mySharing: true, partnerSharing: true, partner, myAnswer: 'accept' })).toBe('connected');
  });

  it('상대가 넘기면 partnerDeclined, 내가 넘기면 passed, 기한이 지나면 expired — 닫힌 편지는 사진이 없다', () => {
    expect(status({ status: 'partnerPassed', why: null, myStories: [] })).toBe('partnerDeclined');
    expect(status({ status: 'passed', why: null, myStories: [] })).toBe('passed');
    const expired = letterFromServer({ ...base, status: 'expired', why: null, myStories: [] });
    expect(expired.status).toBe('expired');
    expect(expired.profiles).toEqual({});
  });

  it('대화가 끝난 연결의 편지는 닫힌 편지 — 기한이 지났다고 하지 않는다 (나간 뒤에도, 리뷰 12-21)', () => {
    const ended = letterFromServer({ ...base, status: 'ended', why: null, myStories: [], myAnswer: 'accept' });
    expect(ended).toMatchObject({ status: 'expired', chatEnded: true, profiles: {} });
  });

  it('내 이야기는 앱의 내 이야기로 — 되돌리기 할 앞 모습도', () => {
    expect(ownStoriesFromServer({ ...base, myStories: [{ id: 's1', text: '고친 글', state: 'approved', previous: { text: '처음 글', state: 'suggested' } }] })).toEqual([
      { id: 's1', text: '고친 글', state: 'approved', previous: { text: '처음 글', state: 'suggested' } },
    ]);
  });
});

describe('서버 편지 합치기', () => {
  const state = (letters: Letter[]): Pick<AppState, 'letters' | 'ownLetterStories'> => ({ letters, ownLetterStories: {} });

  it('서버 편지로 바꾸고, 같은 편지의 열어 본 표시는 남긴다', () => {
    const before = { ...letterFromServer(base), openedByMe: true };
    const merged = mergeServerLetters(state([before]), [{ ...base, mySharing: true }]);
    expect(merged.letters).toHaveLength(1);
    expect(merged.letters[0]).toMatchObject({ id: 'L1', status: 'sharingRequested', openedByMe: true });
    expect(merged.ownLetterStories?.L1).toEqual([{ id: 's1', text: '주말마다 빵을 구워요', state: 'suggested' }]);
  });

  it('서버에 없는 편지는 남기지 않는다 — 편지함을 만들지 않는다', () => {
    const merged = mergeServerLetters(state([{ ...letterFromServer(base), id: 'old' }]), [base]);
    expect(merged.letters.map((l) => l.id)).toEqual(['L1']);
  });

  it('답한 뒤에는 그 편지만 바꾼다', () => {
    const other = { ...letterFromServer(base), id: 'L0' };
    const merged = mergeServerLetter(state([other, { ...letterFromServer(base), openedByMe: true }]), { ...base, status: 'passed', why: null, myStories: [] });
    expect(merged.letters.map((l) => [l.id, l.status, !!l.openedByMe])).toEqual([['L0', 'open', false], ['L1', 'passed', true]]);
    expect(merged.ownLetterStories?.L1).toEqual([]);
  });

  it('이 기기에서 차단한 편지는 서버 편지로 바꿔도 차단으로 남는다 — 다시 받아도 상대가 열리지 않게', () => {
    const blocked = { ...letterFromServer(base), blockedByMe: true };
    const open = { ...base, mySharing: true, partnerSharing: true };
    expect(mergeServerLetters(state([blocked]), [open]).letters[0].blockedByMe).toBe(true);
    expect(mergeServerLetter(state([blocked]), open).letters[0].blockedByMe).toBe(true);
  });
});

describe('편지 사진 주소', () => {
  it('서버가 준 사진 표 경로에 API 주소를 붙인다 — 이미 온전한 주소는 그대로', () => {
    const dto = withPhotoBase({ ...base, mySharing: true, partnerSharing: true, partner: { ...partner, photoUrls: ['letter-photos/abc.def', 'https://p/2'] } },
      'https://api.example/api/v1');
    expect(dto.partner?.photoUrls).toEqual(['https://api.example/api/v1/letter-photos/abc.def', 'https://p/2']);
    expect(withPhotoBase(base, 'https://api.example/api/v1')).toEqual(base);
  });
});
