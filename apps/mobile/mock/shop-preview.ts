import { awaitPurchaseResult, billingDate, emptyShop, finishCheckout, openCheckout } from '../domain/shop';
import type { AppStore } from '../state/app-store';

export function shopPreview(key: 'shop-pending' | 'shop-grace', now: Date): Partial<AppStore> {
  const pending = openCheckout(emptyShop(), 'membership1');
  if (key === 'shop-pending') {
    return { shopLedger: awaitPurchaseResult(pending, new Date(+now - 60_000)), galpiChatAccess: 'expired' };
  }
  const lastPayment = billingDate(now, -1);
  lastPayment.setDate(lastPayment.getDate() - 1);
  const receipt = finishCheckout(pending, pending.order!.id, 'paid', lastPayment)!;
  return { shopLedger: { ...receipt.shop, membership: { ...receipt.shop.membership!, grace: true, graceUntil: new Date(+now + 6 * 86_400_000).toISOString() } },
    tickets: receipt.granted, galpiChatAccess: 'member', trialEndsAt: null };
}
