import type { ConnectionTicket } from '@prologue/shared';
import { POLICY } from '@prologue/shared/policy';

export type ShopProduct = 'membership' | 'ticket';
interface Checkout { id: number; product: ShopProduct; status: 'review' | 'pending' | 'cancelled' | 'failed' | 'paid'; submittedAt?: string }
interface Membership { startedAt: string; period: number; renews: boolean; grace?: boolean }
export interface ShopLedger {
  order: Checkout | null;
  membership: Membership | null;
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

export const paidUntil = (sub: Membership) => billingDate(new Date(sub.startedAt), sub.period + 1);

export function openCheckout(shop: ShopLedger, product: ShopProduct): ShopLedger {
  if (shop.order?.status === 'pending' || shop.order?.status === 'review' || (product === 'membership' && shop.membership)) return shop;
  return { ...shop, order: { id: (shop.order?.id ?? 0) + 1, product, status: 'review' } };
}

export function awaitPurchaseResult(shop: ShopLedger, now: Date): ShopLedger {
  if (shop.order?.status !== 'review') return shop;
  return { ...shop, order: { ...shop.order, status: 'pending', submittedAt: now.toISOString() } };
}

function membershipTickets(sub: Membership): ConnectionTicket[] {
  const expiry = billingDate(new Date(sub.startedAt), sub.period + 1 + POLICY.credit.membershipCarryOverMonths);
  const regular = POLICY.credit.membershipRegularTickets;
  const count = regular + POLICY.credit.membershipSpecialTickets;
  return Array.from({ length: count }, (_, i) => ({
    id: `shop-membership-${sub.startedAt}-${sub.period}-${i}`,
    kind: i < regular ? 'regular' : 'special', expiresAt: expiry.toISOString(),
  }));
}

export function finishCheckout(shop: ShopLedger, orderId: number, outcome: 'paid' | 'cancelled' | 'failed', now: Date) {
  const order = shop.order;
  if (!order || order.id !== orderId || (order.status !== 'pending' && order.status !== 'review')) return null;
  const paidAt = order.submittedAt ? new Date(order.submittedAt) : now;
  const next: ShopLedger = { ...shop, order: { ...order, status: outcome } };
  let granted: ConnectionTicket[] = [];
  if (outcome === 'paid' && order.product === 'membership') {
    if (shop.membership) return null;
    next.membership = { startedAt: paidAt.toISOString(), period: 0, renews: true };
    granted = membershipTickets(next.membership);
  } else if (outcome === 'paid') {
    granted = [{ id: `shop-ticket-${order.id}`, kind: 'regular',
      expiresAt: billingDate(paidAt, POLICY.credit.expiryMonths).toISOString() }];
  }
  return { shop: next, granted };
}

/** 미리보기 전용 갱신. 실제 스토어의 결제 결과를 판단하는 데 사용하지 않는다. */
export function advanceMockMembership(shop: ShopLedger, now: Date) {
  let sub = shop.membership;
  if (!sub || sub.grace || +paidUntil(sub) > +now) return null;
  const granted: ConnectionTicket[] = [];
  if (!sub.renews) return { shop: { ...shop, membership: null }, granted };
  // 앱을 오래 비운 경우도 현재 유효한 포함분만 새로 구성한다.
  const start = new Date(sub.startedAt);
  let period = (now.getFullYear() - start.getFullYear()) * 12 + now.getMonth() - start.getMonth();
  if (+billingDate(start, period) > +now) period -= 1;
  for (let i = Math.max(sub.period + 1, period - POLICY.credit.membershipCarryOverMonths); i <= period; i += 1) {
    granted.push(...membershipTickets({ ...sub, period: i }));
  }
  sub = { ...sub, period };
  return { shop: { ...shop, membership: sub }, granted };
}

export function resolveMockGrace(shop: ShopLedger, outcome: 'renewed' | 'ended', now: Date) {
  const sub = shop.membership;
  if (!sub?.grace || +paidUntil(sub) > +now) return null;
  if (outcome === 'ended') return { shop: { ...shop, membership: null }, granted: [] };
  return advanceMockMembership({ ...shop, membership: { ...sub, renews: true, grace: false } }, now);
}
