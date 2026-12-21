import { describe, expect, it } from 'vitest';
import { profile } from './fixtures';
import {
  acceptLetter,
  applyExpiry,
  canReceiveNextLetter,
  chooseCandidate,
  consentToShare,
  createLetter,
  expiryLabel,
  isAwaitingMyAnswer,
  isExpired,
  isLetterClosed,
  letterCardView,
  letterStampPhoto,
  passLetter,
  pinnedLetter,
  revealedProfile,
  waitsForPartner,
  withdrawSharing,
} from './letters';
import { addDays } from './time';
import type { Letter } from './types';

const sentAt = new Date(2026, 9, 10, 10, 0); // 토요일
const two = () =>
  createLetter({
    id: 'L1',
    sentAt,
    candidates: [
      { id: 'a', storyLine: '주말마다 동네 빵집을 하나씩 찾아다니는 분' },
      { id: 'b', storyLine: '퇴근 후 클라이밍을 하고, 듣는 게 편한 분' },
    ],
    profiles: { a: profile('민준'), b: profile('도윤') },
  });
const one = () =>
  createLetter({
    id: 'L2',
    sentAt,
    candidates: [{ id: 'a', storyLine: '주말마다 동네 빵집을 하나씩 찾아다니는 분' }],
    profiles: { a: profile('민준') },
  });
const shared = (letter: Letter) => consentToShare(consentToShare(letter, 'me', sentAt), 'other', sentAt);
const deadline = (l: Letter) => new Date(l.expiresAt);

describe('소개 편지의 사진 우표', () => {
  const makeLetter = () => createLetter({
    id: 'stamp-example', sentAt, candidates: two().candidates,
    profiles: {
      a: profile('민준', { photoUri: 'main-a', additionalPhotoUris: ['extra-a'] }),
      b: profile('도윤', { photoUri: 'main-b', additionalPhotoUris: ['extra-b'] }),
    },
  });

  it('후보를 고른 뒤 대표 사진만 볼 수 있고 공개 대기 중에도 같은 사진을 쓴다', () => {
    const letter = makeLetter();
    expect(letterStampPhoto(letter, sentAt)).toBeNull();
    const selected = chooseCandidate(letter, 'b');
    for (const state of [selected, consentToShare(selected, 'me', sentAt)]) {
      expect(letterStampPhoto(state, sentAt)).toBe('main-b');
      expect(revealedProfile(state)).toBeNull();
    }
  });

  it('종료·만료·넘김 또는 대표 사진이 없는 편지는 확대할 사진이 없다', () => {
    const selected = chooseCandidate(makeLetter(), 'a');
    expect(letterStampPhoto(selected, sentAt, true)).toBeNull();
    expect(letterStampPhoto(selected, deadline(selected))).toBeNull();
    expect(letterStampPhoto(passLetter(selected), sentAt)).toBeNull();
    expect(letterStampPhoto(one(), sentAt)).toBeNull();
  });
});

describe('공개 동의 대기 중 소개 그만두기', () => {
  const waiting = consentToShare(one(), 'me', sentAt);
  it('편지가 닫히면 뒤늦은 상대 동의로 열리지 않는다', () => {
    const closed = withdrawSharing(waiting, sentAt);
    expect(isLetterClosed(closed, sentAt)).toBe(true);
    expect(consentToShare(closed, 'other', sentAt)).toBe(closed);
    expect(revealedProfile(closed)).toBeNull();
  });
  it('상대 동의 또는 기한 만료가 먼저면 대기 중 철회를 적용하지 않는다', () => {
    const sharedLetter = consentToShare(waiting, 'other', sentAt);
    expect(withdrawSharing(sharedLetter, sentAt)).toBe(sharedLetter);
    expect(withdrawSharing(waiting, deadline(waiting))).toBe(waiting);
  });
});

describe('편지 만들기', () => {
  it('후보가 둘이면 고르는 단계에서 시작한다', () => {
    const l = two();
    expect(l.status).toBe('choosing');
    expect(l.chosenCandidateId).toBeNull();
  });

  it('후보가 하나면 익명 소개부터 열린다', () => {
    const l = one();
    expect(l.status).toBe('open');
    expect(l.chosenCandidateId).toBe('a');
  });

  it('후보는 1~2명만', () => {
    expect(() => createLetter({ id: 'x', sentAt, candidates: [], profiles: {} })).toThrow();
    expect(() =>
      createLetter({
        id: 'x',
        sentAt,
        candidates: [
          { id: 'a', storyLine: '' },
          { id: 'b', storyLine: '' },
          { id: 'c', storyLine: '' },
        ],
        profiles: {},
      }),
    ).toThrow();
  });

  it('만료는 보낸 때로부터 정확히 72시간', () => {
    expect(new Date(one().expiresAt).getTime() - sentAt.getTime()).toBe(72 * 60 * 60 * 1000);
  });
});

describe('만료', () => {
  it('기한 1ms 전에는 열려 있고, 기한 그 순간부터 만료다', () => {
    const l = one();
    const exp = new Date(l.expiresAt).getTime();
    expect(isExpired(l, new Date(exp - 1))).toBe(false);
    expect(isExpired(l, new Date(exp))).toBe(true);
  });

  it('기한 표기는 날짜, 요일, 닫히는 시각', () => {
    expect(expiryLabel(one())).toBe('10월 13일 화요일 오전 10시까지 열려 있어요');
  });

  it('만료되면 답을 기다리는 편지가 아니고, 닫힌다', () => {
    const l = one();
    const at = new Date(l.expiresAt);
    expect(isAwaitingMyAnswer(l, at)).toBe(false);
    expect(applyExpiry([l], at)[0].status).toBe('expired');
  });

  it('상대 답을 기다리던 편지도 기한이 지나면 조용히 닫힌다', () => {
    const l = acceptLetter(shared(one()));
    expect(applyExpiry([l], new Date(l.expiresAt))[0].status).toBe('expired');
  });

  it('이미 답한 편지는 만료 처리로 바뀌지 않는다', () => {
    const l = passLetter(one());
    expect(applyExpiry([l], new Date(l.expiresAt))[0].status).toBe('passed');
  });
});

describe('닫힌 편지', () => {
  it('넘긴 편지는 기한 안이어도 닫혀 있다', () => {
    expect(isLetterClosed(passLetter(one()), sentAt)).toBe(true);
  });

  it('만료된 편지는 기한 안이어도 닫혀 있다', () => {
    const l: Letter = { ...one(), status: 'expired' };
    expect(isLetterClosed(l, sentAt)).toBe(true);
  });

  const waitingForAnswer: [string, () => Letter][] = [
    ['고르는 중인', two],
    ['열린', one],
    ['상대 답을 기다리는', () => acceptLetter(shared(one()))],
  ];
  it.each(waitingForAnswer)('%s 편지는 기한 1ms 전까지 열려 있고, 기한 그 순간부터 닫힌다', (_name, make) => {
    const l = make();
    const exp = new Date(l.expiresAt).getTime();
    expect(isLetterClosed(l, new Date(exp - 1))).toBe(false);
    expect(isLetterClosed(l, new Date(exp))).toBe(true);
  });

  it('연결된 편지는 기한이 한참 지나도 닫히지 않는다', () => {
    const l: Letter = { ...chooseCandidate(two(), 'b'), status: 'connected' };
    const exp = new Date(l.expiresAt);
    expect(isLetterClosed(l, exp)).toBe(false);
    expect(isLetterClosed(l, addDays(exp, 30))).toBe(false);
  });
});

describe('대화방의 편지 카드', () => {
  const line = (text: string) => ({ kind: 'line', text });
  const card = (text: string) => ({ kind: 'card', text, openable: true });

  it('내가 넘긴 편지는 직접 넘긴 상태로 표시한다', () => {
    expect(letterCardView(passLetter(one()), sentAt, false)).toEqual(line('내가 이번 소개를 넘겼어요.'));
  });

  it('만료된 편지는 응답 기한이 지난 상태를 알린다', () => {
    expect(letterCardView({ ...one(), status: 'expired' }, sentAt, false)).toEqual(line('응답 기한이 지나 이번 소개가 끝났어요.'));
  });

  it('수락했다가 기한이 지난 편지도 "닫힌 편지" — 넘겼다고 하지 않는다', () => {
    const l = acceptLetter(shared(one()));
    expect(letterCardView(l, deadline(l), false)).toEqual(line('응답 기한이 지나 이번 소개가 끝났어요.'));
    expect(letterCardView(applyExpiry([l], deadline(l))[0], deadline(l), false)).toEqual(line('응답 기한이 지나 이번 소개가 끝났어요.'));
  });

  it.each([
    ['고르는 중인', two],
    ['열린', one],
  ] as [string, () => Letter][])('%s 편지도 기한이 지나면 "닫힌 편지"', (_name, make) => {
    const l = make();
    expect(letterCardView(l, deadline(l), false)).toEqual(line('응답 기한이 지나 이번 소개가 끝났어요.'));
  });

  it('기한 안의 편지는 상태를 말하는 카드', () => {
    expect(letterCardView(two(), sentAt, false)).toEqual(card('두 분 중 누구 이야기를 먼저 들을까요?'));
    expect(letterCardView(shared(one()), sentAt, false)).toEqual(card('편지가 열려 있어요'));
    expect(letterCardView(acceptLetter(shared(one())), sentAt, false)).toEqual(card('상대분의 답을 기다리는 중이에요'));
  });

  it('연결된 편지는 기한이 지나도 열리고, 연결이 끝나면 카드와 편지 본문이 모두 닫힌다', () => {
    const l: Letter = { ...one(), status: 'connected' };
    const later = addDays(deadline(l), 30);
    expect(letterCardView(l, later, false)).toEqual(card('서로 이야기 나눠 보기로 했어요'));
    expect(letterCardView(l, later, true)).toEqual(line('닫힌 편지'));
    expect(isLetterClosed(l, later, true)).toBe(true);
  });

  it('대화가 끝난 편지는 나가서 연결이 사라져도 "닫힌 편지" — 기한이 지났다고 하지 않는다', () => {
    const l: Letter = { ...one(), status: 'expired', chatEnded: true };
    expect(letterCardView(l, sentAt, false)).toEqual(line('닫힌 편지'));
    expect(isLetterClosed(l, sentAt)).toBe(true);
  });
});

describe('대화방 위에 고정하는 편지', () => {
  const now = new Date(2026, 9, 11, 9, 0);

  it('내 답을 기다리는 편지가 상대 답을 기다리는 편지보다 먼저 — 배열 순서와 상관없이', () => {
    const { candidates, profiles } = one();
    const older = acceptLetter(shared(createLetter({ id: 'L0', sentAt: addDays(sentAt, -2), candidates, profiles })));
    const newer = one();
    expect(pinnedLetter([older, newer], now)).toBe(newer);
  });

  it('상대 답을 기다리는 편지만 있으면 그 편지', () => {
    const l = acceptLetter(shared(one()));
    expect(pinnedLetter([l], now)).toBe(l);
  });

  it('상대 답을 기다리다 기한이 지난 편지는 고정하지 않는다', () => {
    const l = acceptLetter(shared(one()));
    expect(pinnedLetter([l], deadline(l))).toBeNull();
  });

  it('넘긴·연결된·만료된 편지는 고정하지 않는다', () => {
    const letters: Letter[] = [passLetter(one()), { ...one(), status: 'connected' }, { ...one(), status: 'expired' }];
    expect(pinnedLetter(letters, now)).toBeNull();
  });
});

describe('고르지 않은 후보는 열리지 않는다', () => {
  it('고르기 전에는 아무도 열리지 않는다', () => {
    expect(revealedProfile(two())).toBeNull();
  });

  it('익명 소개와 한쪽 동의만으로는 프로필과 대화 수락이 열리지 않는다', () => {
    const anonymous = chooseCandidate(two(), 'b');
    const waiting = consentToShare(anonymous, 'me', sentAt);
    expect(revealedProfile(one())).toBeNull();
    expect(revealedProfile(anonymous)).toBeNull();
    expect(revealedProfile(waiting)).toBeNull();
    expect(acceptLetter(waiting)).toBe(waiting);
    expect(consentToShare(waiting, 'me', sentAt)).toBe(waiting);
    expect(pinnedLetter([waiting], sentAt)).toBe(waiting);
    expect(canReceiveNextLetter([waiting], sentAt, false)).toBe(false);
    expect(consentToShare(waiting, 'other', deadline(waiting))).toBe(waiting);
    expect(applyExpiry([waiting], deadline(waiting))[0].status).toBe('expired');
  });

  it('양쪽 공개 동의 뒤 고른 쪽만 열린다', () => {
    expect(revealedProfile(shared(chooseCandidate(two(), 'b')))?.name).toBe('도윤');
  });

  it('수락 뒤에도 고른 쪽만', () => {
    expect(revealedProfile(acceptLetter(shared(chooseCandidate(two(), 'b'))))?.name).toBe('도윤');
  });

  it('연결된 뒤에도 고른 쪽만', () => {
    const l: Letter = { ...chooseCandidate(two(), 'b'), status: 'connected' };
    expect(revealedProfile(l)?.name).toBe('도윤');
  });

  it('넘기거나 만료되면 사진까지 닫힌다', () => {
    const chosen = chooseCandidate(two(), 'a');
    expect(revealedProfile(passLetter(chosen))).toBeNull();
    expect(revealedProfile(applyExpiry([chosen], new Date(chosen.expiresAt))[0])).toBeNull();
  });

  it('편지에 없는 후보는 고를 수 없다', () => {
    expect(() => chooseCandidate(two(), 'z')).toThrow();
  });

  it('이미 고른 편지는 다시 고를 수 없다', () => {
    const chosen = chooseCandidate(two(), 'a');
    expect(chooseCandidate(chosen, 'b')).toBe(chosen);
  });
});

describe('넘기기', () => {
  it('넘긴 이유는 다듬어 서고에만 남긴다', () => {
    expect(passLetter(one(), '  분위기가 달라요 ').passReason).toBe('분위기가 달라요');
  });

  it('빈 이유는 남기지 않는다', () => {
    expect(passLetter(one(), '   ')).not.toHaveProperty('passReason');
  });

  it('고르는 중에도 둘 다 넘길 수 있다', () => {
    expect(passLetter(two()).status).toBe('passed');
  });

  it('이미 수락한 편지는 넘길 수 없다', () => {
    const accepted = acceptLetter(shared(one()));
    expect(passLetter(accepted)).toBe(accepted);
  });
});

describe('한 번에 한 통', () => {
  const now = new Date(2026, 9, 11, 9, 0);

  it('답하지 않은 편지가 있으면 다음 편지를 받지 않는다', () => {
    expect(canReceiveNextLetter([one()], now, false)).toBe(false);
  });

  it('넘기면 잠금이 풀린다', () => {
    expect(canReceiveNextLetter([passLetter(one())], now, false)).toBe(true);
  });

  it('수락하면 상대 답을 기다리는 동안에도 잠금이 풀린다', () => {
    expect(canReceiveNextLetter([acceptLetter(shared(one()))], now, false)).toBe(true);
  });

  it('만료되면 잠금이 풀린다', () => {
    const l = one();
    expect(canReceiveNextLetter([l], new Date(l.expiresAt), false)).toBe(true);
  });

  it('편지 잠시 쉬기 중에는 받지 않는다', () => {
    expect(canReceiveNextLetter([], now, true)).toBe(false);
  });
});

describe('상대의 답을 기다리는 편지', () => {
  const before = new Date(sentAt.getTime() + 3_600_000);
  it('내가 공개를 허락했거나 수락한 뒤 기한 안이면 기다린다', () => {
    expect(waitsForPartner({ ...one(), status: 'sharingRequested' }, before)).toBe(true);
    expect(waitsForPartner({ ...one(), status: 'acceptedWaiting' }, before)).toBe(true);
  });
  it('내 답을 기다리거나 끝난 편지, 기한이 지난 편지는 기다리지 않는다', () => {
    for (const status of ['open', 'profileOpen', 'connected', 'passed', 'expired'] as const) {
      expect(waitsForPartner({ ...one(), status }, before)).toBe(false);
    }
    expect(waitsForPartner({ ...one(), status: 'acceptedWaiting' }, addDays(sentAt, 4))).toBe(false);
  });
});
