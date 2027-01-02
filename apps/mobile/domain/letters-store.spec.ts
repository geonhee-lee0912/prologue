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

  it('소개 상태를 두고 이야기 먼저는 서버 값으로 — 계정이 바뀌면 지운다', () => {
    resetAccountState();
    const standing = { slowedUntil: null, noShow: { stage: 'reviewing' as const }, leadWithStory: true };
    useAppStore.getState().showServerLetters({ letters: [], paused: false, standing });
    expect(useAppStore.getState()).toMatchObject({ serverStanding: standing, settings: { leadWithStory: true } });
    useAppStore.getState().showServerLead(false);
    expect(useAppStore.getState().settings.leadWithStory).toBe(false);
    useAppStore.getState().showServerStanding({ ...standing, noShow: null });
    expect(useAppStore.getState().serverStanding?.noShow).toBeNull();
    useAppStore.getState().showServerLetters({ letters: [], paused: false });
    expect(useAppStore.getState().serverStanding).toBeNull();
    resetAccountState();
    expect(useAppStore.getState().serverStanding).toBeNull();
    expect(useAppStore.getState().settings.leadWithStory).toBeFalsy();
  });
});

describe('서버 계정의 기다림·다듬기 말', () => {
  it('서버가 말하므로 앱이 예시 카드를 더하지 않는다', () => {
    resetAccountState();
    const passed = ['1', '2', '3'].map(id => ({ ...dto, id, status: 'partnerPassed' as const, sentAt: '2026-12-01T05:00:00.000Z' }));
    useAppStore.getState().showServerLetters({ letters: passed, paused: false });
    useAppStore.setState({ galpiMessages: [] });
    useAppStore.getState().refreshLetterWait();
    expect(useAppStore.getState().galpiMessages).toEqual([]);
    useAppStore.setState({ serverLetters: false });
    useAppStore.getState().refreshLetterWait();
    expect(useAppStore.getState().galpiMessages.map(m => m.kind)).toEqual(['passHelp']);
  });
});
