import { describe, expect, it } from 'vitest';
import { advanceMockMembership, awaitPurchaseResult, billingDate, emptyShop, finishCheckout, openCheckout, paidUntil, resolveMockGrace } from './shop';

const jan = new Date(2027, 0, 31, 17, 10);
function subscribe(product: 'membership1' | 'membership3' = 'membership1') {
  const pending = openCheckout(emptyShop(), product);
  return finishCheckout(pending, pending.order!.id, 'paid', jan)!;
}

describe('모의 결제와 지급', () => {
  it('재진입, 중복 탭, 중복 결과에서 한 번만 반영하고 구독은 연결권을 주지 않는다', () => {
    const pending = openCheckout(emptyShop(), 'membership1');
    expect(openCheckout(pending, 'ticket')).toBe(pending);
    const result = subscribe();
    expect(result.granted).toEqual([]);
    expect(finishCheckout(result.shop, pending.order!.id, 'paid', jan)).toBeNull();
    expect(openCheckout(result.shop, 'membership1')).toBe(result.shop);
    expect(openCheckout(result.shop, 'membership3')).toBe(result.shop);
  });
  it('자동 갱신은 꺼진 채로 시작한다 (컨셉 v2 5.5)', () => {
    expect(subscribe().shop.membership!.renews).toBe(false);
  });
  it('산 연결권은 만료일 없이 한 장 지급한다', () => {
    const pending = openCheckout(emptyShop(), 'ticket');
    const cancelled = finishCheckout(pending, pending.order!.id, 'cancelled', jan)!;
    expect(cancelled.granted).toEqual([]);
    const again = openCheckout(cancelled.shop, 'ticket');
    expect(finishCheckout(again, pending.order!.id, 'paid', jan)).toBeNull();
    const bought = finishCheckout(again, again.order!.id, 'paid', jan)!;
    expect(bought.shop.membership).toBeNull();
    expect(bought.granted).toEqual([{ id: `shop-ticket-${again.order!.id}`, kind: 'regular' }]);
  });
  it('1월 31일 결제의 이용 기한을 원래 결제일에서 계산한다', () => {
    const { shop } = subscribe();
    expect(paidUntil(shop.membership!)).toEqual(new Date(2027, 1, 28, 17, 10));
    const renewing = { ...shop, membership: { ...shop.membership!, renews: true } };
    const renewed = advanceMockMembership(renewing, billingDate(jan, 1))!;
    expect(paidUntil(renewed.membership!)).toEqual(billingDate(jan, 2));
    expect(advanceMockMembership(renewed, billingDate(jan, 1))).toBeNull();
  });
  it('기다림 보상으로 밀린 결제일에 갱신해도 결제 주기를 건너뛰지 않는다 (Codex 리뷰)', () => {
    const { shop } = subscribe();
    const rewards = [0, 0, 1, 1, 2].map((period, i) => ({ at: billingDate(jan, i).toISOString(), period }));
    const sub = { ...shop.membership!, renews: true, period: 2, waitRewards: rewards };
    const renewed = advanceMockMembership({ ...shop, membership: sub }, paidUntil(sub))!;
    expect(renewed.membership!.period).toBe(3);
    expect(+paidUntil(renewed.membership!) - +paidUntil(sub)).toBe(+billingDate(jan, 4) - +billingDate(jan, 3));
  });
  it('3개월 구독은 세 달 단위로 기한을 잡는다', () => {
    const { shop } = subscribe('membership3');
    expect(shop.membership!.months).toBe(3);
    expect(paidUntil(shop.membership!)).toEqual(billingDate(jan, 3));
    expect(advanceMockMembership(shop, billingDate(jan, 2))).toBeNull();
    const renewing = { ...shop, membership: { ...shop.membership!, renews: true } };
    expect(paidUntil(advanceMockMembership(renewing, billingDate(jan, 3))!.membership!)).toEqual(billingDate(jan, 6));
  });
  it('자동 갱신이 꺼져 있으면 이용 기간만 끝난다', () => {
    const { shop } = subscribe();
    expect(advanceMockMembership(shop, jan)).toBeNull();
    expect(advanceMockMembership(shop, billingDate(jan, 1))).toEqual({ ...shop, membership: null });
  });
  it('결과 미확정 시 재구매를 차단하고 지연 승인된 원래 일자를 사용한다', () => {
    const wait = awaitPurchaseResult(openCheckout(emptyShop(), 'membership1'), jan);
    expect(openCheckout(wait, 'membership3')).toBe(wait);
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
  it('유예 중에는 갱신 승인 또는 유예 종료 결과만 한 번 반영한다', () => {
    const { shop } = subscribe();
    const grace = { ...shop, membership: { ...shop.membership!, grace: true } };
    const due = billingDate(jan, 1);
    expect(advanceMockMembership(grace, due)).toBeNull();
    const renewed = resolveMockGrace(grace, 'renewed', due)!;
    expect(paidUntil(renewed.membership!)).toEqual(billingDate(jan, 2));
    expect(resolveMockGrace(renewed, 'renewed', due)).toBeNull();
    expect(resolveMockGrace(grace, 'ended', due)).toEqual({ ...grace, membership: null });
  });
});
