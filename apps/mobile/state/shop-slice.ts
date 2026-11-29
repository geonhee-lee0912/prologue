import type { StateCreator } from 'zustand';
import { advanceMockMembership, emptyShop, finishCheckout, openCheckout, resolveMockGrace, type ShopLedger, type ShopProduct } from '../domain/shop';
import type { AppStore } from './app-store';

export interface ShopSlice {
  shopLedger: ShopLedger;
  beginShopCheckout: (product: ShopProduct) => void;
  finishShopCheckout: (orderId: number, outcome: 'paid' | 'cancelled' | 'failed') => boolean;
  resolveShopGrace: (outcome: 'renewed' | 'ended') => void;
  refreshShopAccess: () => void;
  setShopRenewal: (enabled: boolean) => void;
}

export const createShopSlice: StateCreator<AppStore, [], [], ShopSlice> = (set, get) => ({
  shopLedger: emptyShop(),
  refreshShopAccess: () => set(state => {
    const result = advanceMockMembership(state.shopLedger, new Date());
    if (!result) return state;
    return { shopLedger: result.shop, tickets: [...state.tickets, ...result.granted],
      galpiChatAccess: result.shop.membership ? 'member' : 'expired' };
  }),
  beginShopCheckout: product => {
    if (!__DEV__) return;
    get().refreshShopAccess();
    set(state => ({ shopLedger: openCheckout(state.shopLedger, product) }));
  },
  finishShopCheckout: (id, outcome) => {
    if (!__DEV__) return false;
    const state = get();
    const result = finishCheckout(state.shopLedger, id, outcome, new Date());
    if (!result) return false;
    set({ shopLedger: result.shop, tickets: [...state.tickets, ...result.granted],
      ...(outcome === 'paid' && state.shopLedger.order?.product === 'membership'
        ? { galpiChatAccess: 'member', trialEndsAt: null, membershipNoticeShown: false } : {}) });
    return true;
  },
  resolveShopGrace: outcome => {
    if (!__DEV__) return;
    set(state => {
      const result = resolveMockGrace(state.shopLedger, outcome, new Date());
      if (!result) return state;
      return { shopLedger: result.shop, tickets: [...state.tickets, ...result.granted],
        galpiChatAccess: result.shop.membership ? 'member' : 'expired' };
    });
  },
  setShopRenewal: enabled => {
    get().refreshShopAccess();
    set(state => state.shopLedger.membership ? { shopLedger: {
      ...state.shopLedger, membership: { ...state.shopLedger.membership, renews: enabled },
    } } : state);
  },
});
