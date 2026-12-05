import { describe, expect, it } from 'vitest';
import { emptyState } from './fixtures';
import { chatsFreely } from './galpi-access';
import { gathering, launchProgressNote } from './launch';
import { waitingDays } from './letter-wait';

describe('출시 전 모이는 기간 (컨셉 v2 8장)', () => {
  const before = { ...emptyState(), launch: { progress: 64, openedAt: null } };

  it('열리기 전에는 누구나 갈피와 자유롭게 대화한다', () => {
    expect(gathering(before)).toBe(true);
    expect(chatsFreely({ galpiChatAccess: 'expired', trialEndsAt: null, launch: before.launch }, new Date())).toBe(true);
    expect(chatsFreely({ galpiChatAccess: 'expired', trialEndsAt: null, launch: emptyState().launch }, new Date())).toBe(false);
  });

  it('갈피는 25% 단위를 넘을 때만 말로 전하고, 열림은 따로 알린다', () => {
    expect(launchProgressNote(40, 52)).toContain('52%');
    expect(launchProgressNote(52, 60)).toBeNull();
    expect(launchProgressNote(10, 20)).toBeNull();
    expect(launchProgressNote(90, 100)).toBeNull();
  });

  it('열리기 전에는 기다린 날을 세지 않고, 열린 때부터 센다', () => {
    const now = new Date('2026-12-05T10:00:00+09:00');
    const ready = [{ id: 'r', kind: 'firstIntroReady' as const, from: 'galpi' as const, at: new Date(+now - 30 * 86_400_000).toISOString() }];
    expect(waitingDays({ ...before, galpiMessages: ready }, now)).toBe(0);
    const opened = { ...before, galpiMessages: ready, launch: { progress: 100, openedAt: new Date(+now - 4 * 86_400_000).toISOString() } };
    expect(waitingDays(opened, now)).toBe(4);
  });
});
