import type { LetterDto } from '@prologue/shared';
import { describe, expect, it, vi } from 'vitest';
import { resetAccountState, useAppStore } from '../state/app-store';

vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-secure-store', () => ({ getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {} }));

const dto: LetterDto = {
  id: 'L1', status: 'open', sentAt: '2026-12-21T05:00:00.000Z', expiresAt: '2026-12-24T05:00:00.000Z', why: '이유', offPreference: null,
  mySharing: false, partnerSharing: false, myAnswer: null, myStories: [{ id: 's1', text: '빵을 구워요', state: 'suggested' }], partner: null,
};

describe('서버 편지 놓기', () => {
  it('서버 편지로 바꾸고 소개 쉬기를 서버 값으로 둔다 — 이후 편지 동작은 서버로 간다', () => {
    resetAccountState();
    useAppStore.getState().loadScenario('letterOne');
    useAppStore.getState().showServerLetters({ letters: [dto], paused: true });
    const s = useAppStore.getState();
    expect(s.serverLetters).toBe(true);
    expect(s.letters.map(l => [l.id, l.status])).toEqual([['L1', 'open']]);
    expect(s.ownLetterStories?.L1).toEqual([{ id: 's1', text: '빵을 구워요', state: 'suggested' }]);
    expect(s.settings.pauseLetters).toBe(true);
  });

  it('편지 하나를 바꾸고 소개 쉬기만 따로 둔다', () => {
    resetAccountState();
    useAppStore.getState().showServerLetters({ letters: [dto], paused: false });
    useAppStore.getState().showServerLetter({ ...dto, mySharing: true });
    useAppStore.getState().showServerPause(true);
    const s = useAppStore.getState();
    expect(s.letters[0].status).toBe('sharingRequested');
    expect(s.settings.pauseLetters).toBe(true);
  });

  it('계정이 바뀌면 서버 편지 표시도 지운다', () => {
    useAppStore.getState().showServerLetters({ letters: [dto], paused: false });
    resetAccountState();
    expect(useAppStore.getState().serverLetters).toBe(false);
  });
});
