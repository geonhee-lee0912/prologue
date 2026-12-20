import { describe, expect, it, vi } from 'vitest';
import type { GalpiMessage } from '../domain/types';
import { areaCardToConfirm, confirmAreasOnServer, confirmCardAreas } from '../lib/meeting-area-server';

vi.mock('../lib/auth-storage', () => ({ authStorage: {} }));
vi.mock('../lib/profile-server-live', () => ({ liveProfileDeps: {} }));
vi.mock('../lib/profile-server', () => ({ loadProfileWithin: vi.fn(), saveCriteriaToServer: vi.fn() }));
vi.mock('../lib/galpi-server', () => ({ answerOnGalpiServer: vi.fn() }));
vi.mock('../state/app-store', () => ({ useAppStore: { getState: () => ({}) } }));

const criteria = { targetGender: 'male' as const, anyAge: true, minAge: '', maxAge: '', meetingAreas: ['성수'], longDistance: '' };
const ready: GalpiMessage = { id: 'r1', kind: 'text', from: 'galpi', text: '준비 끝', at: '2026-12-20T00:00:00.000Z',
  quickReply: { type: 'intro_ready', options: [], answeredKey: null } };

function deps(overrides: Record<string, unknown> = {}) {
  const calls: string[] = [];
  const d = {
    save: () => { calls.push('save'); },
    sync: async () => { calls.push('sync'); return 'ok' as const; },
    mark: (_id: string, key: string | null) => { calls.push('mark:' + key); },
    answer: async () => { calls.push('answer'); return { kind: 'ok' as const, messages: [ready] }; },
    add: (messages: GalpiMessage[]) => { calls.push('add:' + messages.length); },
    ready: () => { calls.push('ready'); },
    ...overrides,
  };
  return { d, calls };
}

describe('confirmAreasOnServer — 만날 지역 확인을 서버로 (소개 준비 연결 설계)', () => {
  it('기준을 저장한 뒤 서버에 답하고 준비 끝 말을 넣는다', async () => {
    const { d, calls } = deps();
    expect(await confirmAreasOnServer('a1', criteria, d)).toBe('ok');
    expect(calls).toEqual(['save', 'sync', 'mark:confirm', 'answer', 'add:1', 'ready']);
  });

  it('이미 답해 서버 기록을 다시 가져왔을 때는 상태의 준비 끝으로 안다', async () => {
    const { d, calls } = deps({ answer: async () => { calls.push('answer'); return { kind: 'ok' as const, messages: [], introReady: true }; } });
    expect(await confirmAreasOnServer('a1', criteria, d)).toBe('ok');
    expect(calls).toEqual(['save', 'sync', 'mark:confirm', 'answer', 'add:0', 'ready']);
  });

  it('기준 저장이 실패하면 서버에 답하지 않는다', async () => {
    const { d, calls } = deps({ sync: async () => { calls.push('sync'); return 'failed' as const; } });
    expect(await confirmAreasOnServer('a1', criteria, d)).toBe('failed');
    expect(calls).not.toContain('answer');
  });

  it('서버 답이 실패하면 표시를 되돌린다', async () => {
    const { d, calls } = deps({ answer: async () => { calls.push('answer'); return { kind: 'failed' as const, reason: 'failed' as const }; } });
    expect(await confirmAreasOnServer('a1', criteria, d)).toBe('failed');
    expect(calls).toEqual(['save', 'sync', 'mark:confirm', 'answer', 'mark:null']);
  });

  it('이미 답했다(다른 기기)면 가져온 말로 맞춘다', async () => {
    const { d, calls } = deps({ answer: async () => { calls.push('answer'); return { kind: 'ok' as const, messages: [] }; } });
    expect(await confirmAreasOnServer('a1', criteria, d)).toBe('ok');
    expect(calls).toEqual(['save', 'sync', 'mark:confirm', 'answer', 'add:0']);
  });

  it('고른 지역이 없으면 아무것도 하지 않는다', async () => {
    const { d, calls } = deps();
    expect(await confirmAreasOnServer('a1', { ...criteria, meetingAreas: [] }, d)).toBe('failed');
    expect(calls).toEqual([]);
  });
});

describe('areaCardToConfirm — 소개 기준 화면에서 지역을 바꾸면 열린 카드를 확인한다', () => {
  const card: GalpiMessage = { id: 'a1', kind: 'text', from: 'galpi', text: '지역을 골라 주세요', at: '2026-12-20T00:00:00.000Z',
    quickReply: { type: 'meeting_area', options: [{ key: 'confirm', label: '이 지역이 좋아요' }], answeredKey: null } };

  it('열린 카드가 있고 지역이 바뀌었으면 그 카드', () => {
    expect(areaCardToConfirm([card], [], ['성수'])).toBe('a1');
  });

  it('지역이 그대로거나 비었으면 확인하지 않는다', () => {
    expect(areaCardToConfirm([card], ['성수'], ['성수'])).toBeNull();
    expect(areaCardToConfirm([card], ['성수'], [])).toBeNull();
  });

  it('열린 카드가 없으면 null', () => {
    expect(areaCardToConfirm([], [], ['성수'])).toBeNull();
  });
});

describe('confirmCardAreas — 카드에서 고른 지역만 바꾸고 나머지 기준은 서버의 값을 지킨다', () => {
  const saved = { ...criteria, targetGender: 'female' as const, anyAge: false, minAge: '29', maxAge: '35', meetingAreas: [], longDistance: '괜찮아요' };

  it('앱이 프로필을 받아 두었으면 그 기준에 지역만 바꿔 저장한다', async () => {
    const { d } = deps();
    const synced: unknown[] = [];
    const result = await confirmCardAreas('a1', ['성수'], { ...d, sync: async c => { synced.push(c); return 'ok'; },
      current: () => saved, hydrate: async () => { throw new Error('받지 않아야 한다'); } });
    expect(result).toBe('ok');
    expect(synced).toEqual([{ ...saved, meetingAreas: ['성수'] }]);
  });

  it('프로필을 아직 못 받았으면(시작 화면을 건너뜀) 서버에서 먼저 받은 기준에 지역만 바꾼다', async () => {
    const { d } = deps();
    const synced: unknown[] = [];
    const result = await confirmCardAreas('a1', ['성수'], { ...d, sync: async c => { synced.push(c); return 'ok'; },
      current: () => null, hydrate: async () => saved });
    expect(result).toBe('ok');
    expect(synced).toEqual([{ ...saved, meetingAreas: ['성수'] }]);
  });

  it('프로필을 받지 못하면 빈 기준으로 덮어쓰지 않고 실패한다', async () => {
    const { d, calls } = deps();
    const result = await confirmCardAreas('a1', ['성수'], { ...d, current: () => null, hydrate: async () => null });
    expect(result).toBe('failed');
    expect(calls).toEqual([]);
  });
});
