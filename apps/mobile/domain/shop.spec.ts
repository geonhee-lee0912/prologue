import { describe, expect, it } from 'vitest';
import { advanceMockMembership, awaitPurchaseResult, billingDate, emptyShop, finishCheckout, openCheckout, paidUntil, resolveMockGrace } from './shop';

const jan = new Date(2027, 0, 31, 17, 10);
function subscribe() {
  const pending = openCheckout(emptyShop(), 'membership');
  return finishCheckout(pending, pending.order!.id, 'paid', jan)!;
}

describe('모의 결제와 지급', () => {
  it('재진입, 중복 탭, 중복 결과에서 한 번만 지급한다', () => {
    const pending = openCheckout(emptyShop(), 'membership');
    expect(openCheckout(pending, 'ticket')).toBe(pending);
    const result = subscribe();
    expect(result.granted.map(t => t.kind)).toEqual(['regular', 'regular', 'regular', 'special']);
    expect(finishCheckout(result.shop, pending.order!.id, 'paid', jan)).toBeNull();
    expect(openCheckout(result.shop, 'membership')).toBe(result.shop);
  });
  it('취소 후 새 주문에는 지난 주문의 결과를 적용하지 않는다', () => {
    const pending = openCheckout(emptyShop(), 'ticket');
    const cancelled = finishCheckout(pending, pending.order!.id, 'cancelled', jan)!;
    expect(cancelled.granted).toEqual([]);
    const again = openCheckout(cancelled.shop, 'ticket');
    expect(finishCheckout(again, pending.order!.id, 'paid', jan)).toBeNull();
    const bought = finishCheckout(again, again.order!.id, 'paid', jan)!;
    expect(bought.shop.membership).toBeNull();
    expect(bought.granted).toHaveLength(1);
  });
  it('1월 31일 지급분의 이용 기한과 이월 기한을 원래 결제일에서 계산한다', () => {
    const result = subscribe();
    expect(paidUntil(result.shop.membership!)).toEqual(new Date(2027, 1, 28, 17, 10));
    expect(new Date(result.granted[0].expiresAt)).toEqual(new Date(2027, 2, 31, 17, 10));
    const renewed = advanceMockMembership(result.shop, billingDate(jan, 1))!;
    expect(renewed.granted).toHaveLength(4);
    expect(paidUntil(renewed.shop.membership!)).toEqual(billingDate(jan, 2));
    expect(advanceMockMembership(renewed.shop, billingDate(jan, 1))).toBeNull();
  });
  it('갱신 해제 뒤에는 새 지급 없이 이용 기간만 끝난다', () => {
    const result = subscribe();
    const cancelled = { ...result.shop, membership: { ...result.shop.membership!, renews: false } };
    expect(advanceMockMembership(cancelled, jan)).toBeNull();
    expect(advanceMockMembership(cancelled, billingDate(jan, 1))).toEqual({ shop: { ...cancelled, membership: null }, granted: [] });
  });
  it('결과 미확정 시 재구매를 차단하고 지연 승인된 원래 일자를 사용한다', () => {
    const wait = awaitPurchaseResult(openCheckout(emptyShop(), 'membership'), jan);
    expect(openCheckout(wait, 'membership')).toBe(wait);
    expect(openCheckout(wait, 'ticket')).toBe(wait);
    const receipt = finishCheckout(wait, wait.order!.id, 'paid', billingDate(jan, 1))!;
    expect(receipt.shop.membership?.startedAt).toBe(jan.toISOString());
    expect(finishCheckout(receipt.shop, wait.order!.id, 'paid', jan)).toBeNull();
  });
  it('실패 응답을 받은 뒤 새 주문을 만들고 이전 주문은 지급하지 않는다', () => {
    const wait = awaitPurchaseResult(openCheckout(emptyShop(), 'ticket'), jan);
    const result = finishCheckout(wait, wait.order!.id, 'failed', jan)!;
    expect(result.granted).toHaveLength(0);
    const retry = openCheckout(result.shop, 'ticket');
    expect(retry.order!.id).not.toEqual(wait.order!.id);
    expect(finishCheckout(retry, wait.order!.id, 'paid', jan)).toBeNull();
  });
  it('유예 중 추가 지급은 없고 갱신 승인 또는 유예 종료 결과만 한 번 반영한다', () => {
    const { shop } = subscribe();
    const grace = { ...shop, membership: { ...shop.membership!, grace: true } };
    const due = billingDate(jan, 1);
    expect(advanceMockMembership(grace, due)).toBeNull();
    const renewed = resolveMockGrace(grace, 'renewed', due)!;
    expect(renewed.granted).toHaveLength(4);
    expect(resolveMockGrace(renewed.shop, 'renewed', due)).toBeNull();
    expect(resolveMockGrace(grace, 'ended', due)).toEqual({ shop: { ...grace, membership: null }, granted: [] });
  });
});
