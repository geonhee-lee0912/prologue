import { describe, expect, it } from 'vitest';
import { checkStart, finishCheck, myVerifiedLines, setFilter, setVisible, startCheck, type MyConditions } from './conditions';
import { emptyShop, finishCheckout, openCheckout, type ShopLedger } from './shop';
import { refundNotice } from './refund-notice';

const now = new Date('2026-12-06T10:00:00+09:00');
const member: ShopLedger = { ...emptyShop(), membership: { startedAt: '2026-12-01T00:00:00+09:00', months: 1, period: 0, renews: false } };

describe('조건 인증 (컨셉 v2 5.6·6장)', () => {
  it('멤버십이면 결제 없이, 아니면 결제한 1건을 써서 확인을 시작한다', () => {
    expect(checkStart({}, member, 'income', now)).toBe('membership');
    expect(checkStart({}, emptyShop(), 'income', now)).toBe('needsFee');
    const paid = { ...emptyShop(), conditionChecks: 1 };
    const started = startCheck({}, paid, 'income', now)!;
    expect(started.conditions.income?.checking).toEqual({ since: now.toISOString(), paid: 'fee' });
    expect(started.shop.conditionChecks).toBe(0);
    expect(startCheck({}, emptyShop(), 'income', now)).toBeNull();
  });

  it('유예 중이거나 끝난 멤버십은 인증을 포함하지 않는다', () => {
    expect(checkStart({}, { ...member, membership: { ...member.membership!, grace: true } }, 'income', now)).toBe('needsFee');
    expect(checkStart({}, member, 'income', new Date('2027-02-01T00:00:00+09:00'))).toBe('needsFee');
  });

  it('무료 체험 중이어도 멤버십이 없으면 실비를 낸다 (운영자 결정 12-06)', async () => {
    const { vi } = await import('vitest');
    vi.doMock('react-native', () => ({ Platform: { OS: 'ios' } }));
    vi.doMock('expo-secure-store', () => ({ getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {} }));
    const { useAppStore } = await import('../state/app-store');
    const store = useAppStore.getState;
    store().loadScenario('letterOne');
    expect(store().startTrial()).toBe(true);
    expect(store().startConditionCheck('income')).toBe(false);
    expect(checkStart(store().conditions, store().shopLedger, 'income', new Date())).toBe('needsFee');
  });

  it('확인 중에는 다시 시작하지 않는다', () => {
    const started = startCheck({}, member, 'education', now)!;
    expect(checkStart(started.conditions, member, 'education', now)).toBe('busy');
  });

  it('조건 인증 실비를 결제하면 쓸 수 있는 1건이 생기고 멤버십은 생기지 않는다', () => {
    const order = openCheckout(emptyShop(), 'conditionCheck').order!;
    const result = finishCheckout(openCheckout(emptyShop(), 'conditionCheck'), order.id, 'paid', now)!;
    expect(result.shop.conditionChecks).toBe(1);
    expect(result.shop.membership).toBeNull();
    expect(result.granted).toEqual([]);
  });

  it('결제 전에 확인을 시작하면 환불할 수 없다고 알린다', () => {
    expect(refundNotice('conditionCheck').join(' ')).toContain('확인을 시작하면 결과와 관계없이 환불할 수 없어요');
  });
});

describe('필터와 공개 (컨셉 v2 6장)', () => {
  const verified = finishCheck(startCheck({}, member, 'education', now)!.conditions, 'education', 2, now)!;

  it('확인이 끝나면 단계와 때가 남는다', () => {
    expect(verified.education).toEqual({ verified: { level: 2, at: now.toISOString() } });
    expect(finishCheck(verified, 'education', 9, now)).toBeNull();
  });

  it('필터는 인증한 조건에만, 고를 수 있는 단계로만 건다 — 내 값보다 높아도 된다', () => {
    expect(setFilter({}, 'education', 1)).toBeNull();
    expect(setFilter(verified, 'education', 0)).toBeNull();
    expect(setFilter(verified, 'education', 3)?.education?.filter).toBe(3);
    const cleared = setFilter(setFilter(verified, 'education', 3)!, 'education', null)!;
    expect(cleared.education).not.toHaveProperty('filter');
  });

  it('공개는 인증한 조건만 따로 고르고, 고른 것만 편지에 담긴다', () => {
    expect(setVisible({}, 'income', true)).toBeNull();
    const shown: MyConditions = setVisible(verified, 'education', true)!;
    expect(myVerifiedLines(verified)).toEqual([]);
    expect(myVerifiedLines(shown)).toEqual(['학력 · 대학교 졸업 (2026년 12월 인증)']);
  });
});
