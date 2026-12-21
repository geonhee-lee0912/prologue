import type { OwnVenueVisit } from '@prologue/shared';
import { describe, expect, it, vi } from 'vitest';
import { refreshVenueVisits, type VenueVisitDeps } from '../lib/venue-visits';

vi.mock('../lib/auth-storage', () => ({ authStorage: {} }));
vi.mock('../state/app-store', () => ({ useAppStore: { getState: () => ({}) } }));

const visit: OwnVenueVisit = { appointmentId: 'A1', venueId: 'onion-seongsu', visitedAt: '2026-12-20T10:00:00.000Z' };

function deps(over: Partial<VenueVisitDeps> = {}) {
  const shown: OwnVenueVisit[][] = [];
  const d: VenueVisitDeps = {
    usesServer: async () => true,
    currentAccount: async () => 'A',
    fetch: async () => ({ kind: 'ok', value: { visits: [visit] } }),
    show: visits => { shown.push(visits); },
    ...over,
  };
  return { d, shown };
}

describe('내 장소 후기 자리 받기 (약속과 만남 리뷰 12-21)', () => {
  it('서버 계정이면 받아 만남에 넣는다', async () => {
    const { d, shown } = deps();
    await refreshVenueVisits(d);
    expect(shown).toEqual([[visit]]);
  });

  it('예시 계정·실패·그사이 계정이 바뀌면 넣지 않는다', async () => {
    for (const over of [
      { usesServer: async () => false },
      { fetch: async () => ({ kind: 'failed' as const, reason: 'failed' as const }) },
    ] satisfies Partial<VenueVisitDeps>[]) {
      const { d, shown } = deps(over);
      await refreshVenueVisits(d);
      expect(shown).toEqual([]);
    }
    let account = 'A';
    const { d, shown } = deps({ currentAccount: async () => account, fetch: async () => { account = 'B'; return { kind: 'ok', value: { visits: [visit] } }; } });
    await refreshVenueVisits(d);
    expect(shown).toEqual([]);
  });
});
