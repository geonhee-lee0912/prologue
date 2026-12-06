import { describe, expect, it } from 'vitest';
import { answerOffer, canPitch, trialOfferAfterLetter } from './subscription-pitch';
import type { Connection, GalpiMessage, Letter, Meeting } from './types';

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

describe('힘든 순간 뒤에는 권하지 않는다 (컨셉 v2 5.2, 운영자 결정 12-06)', () => {
  const ago = (days: number) => new Date(now - days * DAY).toISOString();
  const room = (extra: Partial<Connection>): Connection => ({
    id: 'r', name: '상대', photoUri: null, letterId: 'l', connectedAt: ago(10), ended: false, celebrated: true, lastReadAt: null, messages: [], ...extra,
  });

  it('상대가 편지를 넘긴 뒤 3일은 권하지 않고, 지나면 다시 권할 수 있다', () => {
    const declined = { id: 'l', status: 'partnerDeclined', expiresAt: ago(2) } as Letter;
    expect(canPitch({ ...base, letters: [declined] }, now)).toBe(false);
    expect(canPitch({ ...base, letters: [{ ...declined, expiresAt: ago(3) }] }, now)).toBe(true);
  });

  it('상대가 대화를 끝냈거나 말없이 사라졌을 때, 내 첫 메시지에 답이 없을 때도 쉰다', () => {
    expect(canPitch({ ...base, connections: [room({ ended: true, endKind: 'them', endedAt: ago(1) })] }, now)).toBe(false);
    expect(canPitch({ ...base, connections: [room({ ended: true, endKind: 'faded', endedAt: ago(1) })] }, now)).toBe(false);
    // 내가 끝낸 대화는 힘든 순간으로 보지 않는다
    expect(canPitch({ ...base, connections: [room({ ended: true, endKind: 'me', endedAt: ago(1) })] }, now)).toBe(true);
    const unanswered = room({ connectedAt: ago(4), messages: [{ id: 'm', from: 'me', text: '안녕하세요', at: ago(4) }] });
    // 첫 메시지 뒤 48시간이 지나 답이 없다고 정해진 때(2일 전)부터 3일
    expect(canPitch({ ...base, connections: [unanswered] }, now)).toBe(false);
  });

  it('상대가 약속에 나오지 않았을 때와 내가 노쇼 알림·멈춤 중일 때도 권하지 않는다', () => {
    const noShow = { connectionId: 'r', date: ago(1), feedbackGiven: true, attendance: 'noShow' } as Meeting;
    expect(canPitch({ ...base, meetings: [noShow] }, now)).toBe(false);
    const reports = [{ partnerId: 'a', at: ago(2) }, { partnerId: 'b', at: ago(1) }];
    expect(canPitch({ ...base, noShowReports: reports, noShowAppeal: null }, now)).toBe(false);
  });
});
