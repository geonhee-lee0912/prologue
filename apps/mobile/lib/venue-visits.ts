/**
 * 내 장소 후기 자리 받기 — 대화방이 목록에서 사라져도(나감·차단) 그 만남의 장소 후기 줄이 열리게 (약속과 만남 리뷰 12-21).
 * 서버 계정만. 기다리는 사이 계정이 바뀌었으면 돌아온 것을 버린다
 */
import type { OwnVenueVisit, OwnVenueVisitsDto } from '@prologue/shared';
import { useAppStore } from '../state/app-store';
import { api } from './api';
import { authStorage } from './auth-storage';
import { galpiUsesServer } from './galpi-server';
import { call, type RoomServerResult } from './rooms-server';

export type VenueVisitDeps = {
  usesServer: () => Promise<boolean>;
  currentAccount: () => Promise<string | null>;
  fetch: () => Promise<RoomServerResult<OwnVenueVisitsDto>>;
  show: (visits: OwnVenueVisit[]) => void;
};

const live: VenueVisitDeps = {
  usesServer: () => galpiUsesServer(),
  currentAccount: () => authStorage.storedAccount(),
  fetch: () => call(token => api.myVenueVisits(token)),
  show: visits => useAppStore.getState().showServerVisits(visits),
};

export async function refreshVenueVisits(deps: VenueVisitDeps = live): Promise<void> {
  if (!(await deps.usesServer())) return;
  const account = await deps.currentAccount().catch(() => null);
  const result = await deps.fetch();
  if (result.kind !== 'ok' || !account || (await deps.currentAccount().catch(() => null)) !== account) return;
  deps.show(result.value.visits);
}
