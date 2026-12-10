import { describe, expect, it } from 'vitest';
import { galpiEntryMessage } from './galpi-read';
import type { GalpiMessage } from './types';

const at = (minute: number) => new Date(Date.UTC(2026, 11, 10, 3, minute)).toISOString();
const state = (galpiMessages: GalpiMessage[], galpiReadIds: string[] = []) =>
  ({ galpiMessages, letters: [], connections: [], galpiLastReadAt: null, galpiReadIds });

describe('갈피 대화방을 열 때 먼저 보여 줄 메시지', () => {
  const check: GalpiMessage = { id: 'check', kind: 'meetingAreaCheck', from: 'galpi', areas: ['성동구'], confirmed: false, at: at(0) };
  const letter: GalpiMessage = { id: 'letter', kind: 'letter', from: 'galpi', letterId: 'L1', at: at(1) };
  const after: GalpiMessage = { id: 'after', kind: 'text', from: 'galpi', text: '안녕하세요', at: at(2) };

  it('안 읽은 새 편지가 있으면 더 앞의 안 읽은 메시지보다 편지를 먼저 보여 준다', () => {
    expect(galpiEntryMessage(state([check, letter, after]))?.id).toBe('letter');
  });
  it('편지가 없거나 이미 읽었으면 안 읽은 첫 메시지를 보여 준다', () => {
    expect(galpiEntryMessage(state([check, after]))?.id).toBe('check');
    expect(galpiEntryMessage(state([check, letter, after], ['letter']))?.id).toBe('check');
  });
  it('모두 읽었으면 보여 줄 메시지가 없다', () => {
    expect(galpiEntryMessage(state([check], ['check']))).toBeUndefined();
  });
});
