import { describe, expect, it } from 'vitest';
import { answerOffer, canPitch, trialOfferAfterLetter } from './subscription-pitch';
import type { GalpiMessage } from './types';

const DAY = 86_400_000;
const now = Date.parse('2026-12-05T10:00:00+09:00');
const base = { galpiChatAccess: 'trial' as const, pitchRestUntil: null, galpiMessages: [] as GalpiMessage[], trialEndsAt: null };

describe('구독 권유 쉬기 (컨셉 v2 5.2)', () => {
  it('체험을 쓰지 않은 무료 사용자에게 편지가 오면 체험을 한 번 권한다', () => {
    expect(trialOfferAfterLetter(base, 'o1', now)).toMatchObject({ kind: 'subscriptionOffer', offer: 'trial' });
  });

  it('구독 중·체험을 이미 시작한 사람에게는 권하지 않는다', () => {
    expect(trialOfferAfterLetter({ ...base, galpiChatAccess: 'member' }, 'o1', now)).toBeNull();
    expect(trialOfferAfterLetter({ ...base, trialEndsAt: now + DAY }, 'o1', now)).toBeNull();
  });

  it('답하지 않은 권유가 있으면 새로 권하지 않는다', () => {
    const offer = trialOfferAfterLetter(base, 'o1', now)!;
    expect(canPitch({ ...base, galpiMessages: [offer] }, now)).toBe(false);
  });

  it('"괜찮아요"는 7일, "한동안 묻지 않기"는 30일 쉬고 그 뒤 다시 권할 수 있다', () => {
    const offer = trialOfferAfterLetter(base, 'o1', now)!;
    const later = answerOffer({ galpiMessages: [offer] }, 'o1', 'later', now)!;
    expect(later.pitchRestUntil).toBe(now + 7 * DAY);
    const rested = { ...base, ...later };
    expect(canPitch(rested, now + 7 * DAY - 1)).toBe(false);
    expect(canPitch(rested, now + 7 * DAY)).toBe(true);

    const mute = answerOffer({ galpiMessages: [offer] }, 'o1', 'mute', now)!;
    expect(mute.pitchRestUntil).toBe(now + 30 * DAY);
    expect(canPitch({ ...base, ...mute }, now + 29 * DAY)).toBe(false);
  });

  it('받아들이면 쉬는 기간이 생기지 않고, 이미 답한 권유는 바꾸지 않는다', () => {
    const offer = trialOfferAfterLetter(base, 'o1', now)!;
    const accepted = answerOffer({ galpiMessages: [offer] }, 'o1', 'accepted', now)!;
    expect(accepted.pitchRestUntil).toBeUndefined();
    expect(answerOffer(accepted, 'o1', 'mute', now)).toBeNull();
  });
});
