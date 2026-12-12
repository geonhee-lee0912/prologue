import type { ConnectionTicket } from '@prologue/shared';
import { POLICY } from '@prologue/shared/policy';

/** 구독은 1개월·3개월, 연결권은 한 장씩, 조건 인증 실비는 한 건씩 (컨셉 v2 5.3·5.6) */
export type ShopProduct = 'membership1' | 'membership3' | 'ticket' | 'conditionCheck';
export const membershipMonths = (product: ShopProduct) => product === 'membership3' ? 3 : product === 'membership1' ? 1 : null;
interface Checkout { id: number; product: ShopProduct; status: 'review' | 'pending' | 'cancelled' | 'failed' | 'paid'; submittedAt?: string }
/** period: 지금 몇 번째 결제 주기인지(0부터). 자동 갱신(renews)은 사용자가 켤 때만 (컨셉 v2 5.5) */
/** waitRewards: 기다림 보상으로 늘린 기록. 늘린 날만큼 이용 기간과 다음 결제일이 밀린다 (컨셉 v2 3.5) */
/** graceUntil: 스토어가 알려 준 갱신 유예 기한. 스토어마다 길이가 달라 앱이 정하지 않는다 */
interface Membership { startedAt: string; months: 1 | 3; period: number; renews: boolean; grace?: boolean; graceUntil?: string; waitRewards?: { at: string; period: number }[] }
export interface ShopLedger {
  order: Checkout | null;
  membership: Membership | null;
  /** 결제했지만 아직 확인을 시작하지 않은 조건 인증 건수 */
  conditionChecks?: number;
}
export const emptyShop = (): ShopLedger => ({ order: null, membership: null });

/** 다음 달에 같은 날짜가 없으면 그 달 마지막 날. 이후 달은 원래 시작일을 기준으로 계산한다. */
export function billingDate(anchor: Date, months: number): Date {
  const date = new Date(anchor);
  const day = date.getDate();
  date.setDate(1);
  date.setMonth(date.getMonth() + months);
  const last = new Date(date.getFullYear(), date.getMonth() + 1, 0).getDate();
  date.setDate(Math.min(day, last));
  return date;
}

export const waitRewardDays = (sub: Membership) => (sub.waitRewards?.length ?? 0) * POLICY.waiting.rewardDays;
export const paidUntil = (sub: Membership) =>
  new Date(+billingDate(new Date(sub.startedAt), (sub.period + 1) * sub.months) + waitRewardDays(sub) * 86_400_000);

export function openCheckout(shop: ShopLedger, product: ShopProduct): ShopLedger {
  if (shop.order?.status === 'pending' || shop.order?.status === 'review' || (membershipMonths(product) !== null && shop.membership)) return shop;
  return { ...shop, order: { id: (shop.order?.id ?? 0) + 1, product, status: 'review' } };
}

export function awaitPurchaseResult(shop: ShopLedger, now: Date): ShopLedger {
  if (shop.order?.status !== 'review') return shop;
  return { ...shop, order: { ...shop.order, status: 'pending', submittedAt: now.toISOString() } };
}

/** 구독은 연결권을 주지 않는다 — 구독 중에는 연결이 무료다. 산 연결권은 만료되지 않는다 */
export function finishCheckout(shop: ShopLedger, orderId: number, outcome: 'paid' | 'cancelled' | 'failed', now: Date) {
  const order = shop.order;
  if (!order || order.id !== orderId || (order.status !== 'pending' && order.status !== 'review')) return null;
  const paidAt = order.submittedAt ? new Date(order.submittedAt) : now;
  const next: ShopLedger = { ...shop, order: { ...order, status: outcome } };
  const months = membershipMonths(order.product);
  let granted: ConnectionTicket[] = [];
  if (outcome === 'paid' && months !== null) {
    if (shop.membership) return null;
    next.membership = { startedAt: paidAt.toISOString(), months, period: 0, renews: POLICY.membership.renewsByDefault };
  } else if (outcome === 'paid' && order.product === 'conditionCheck') {
    next.conditionChecks = (shop.conditionChecks ?? 0) + 1;
  } else if (outcome === 'paid') {
    granted = [{ id: `shop-ticket-${order.id}`, kind: 'regular' }];
  }
  return { shop: next, granted };
}

/** 미리보기 전용 갱신. 실제 스토어의 결제 결과를 판단하는 데 사용하지 않는다. */
export function advanceMockMembership(shop: ShopLedger, now: Date): ShopLedger | null {
  const sub = shop.membership;
  if (!sub || sub.grace || +paidUntil(sub) > +now) return null;
  if (!sub.renews) return { ...shop, membership: null };
  // 앱을 오래 비운 경우도 지금 속한 결제 주기로 바로 맞춘다. 기다림 보상으로 밀린 결제일을 따라 한 주기씩 넘긴다
  let period = sub.period + 1;
  while (+paidUntil({ ...sub, period }) <= +now) period += 1;
  return { ...shop, membership: { ...sub, period } };
}

export function resolveMockGrace(shop: ShopLedger, outcome: 'renewed' | 'ended', now: Date): ShopLedger | null {
  const sub = shop.membership;
  if (!sub?.grace || +paidUntil(sub) > +now) return null;
  if (outcome === 'ended') return { ...shop, membership: null };
  return advanceMockMembership({ ...shop, membership: { ...sub, renews: true, grace: false } }, now);
}

/** 결제 금액은 스토어가 내려주는 현지화 가격을 그대로 보인다. 금액은 저장소에 적지 않는다 — 스토어 연결 전에는 자리만 보인다 */
export const STORE_PRICE_PLACEHOLDER = '스토어 가격';
