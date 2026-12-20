import { describe, expect, it } from 'vitest';
import { galpiEntryMessage, galpiReadThrough, withRestoredGalpiRead } from './galpi-read';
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

describe('galpiReadThrough — 차례로 읽은 마지막 위치', () => {
  const g = (id: string, minute: number): GalpiMessage => ({ id, kind: 'text', from: 'galpi', text: id, at: at(minute) });
  const me: GalpiMessage = { id: 'me', kind: 'text', from: 'me', text: '네', at: at(1) };
  it('returns the last read time when every galpi message is read', () => {
    expect(galpiReadThrough(state([g('a', 0), g('b', 1), g('c', 2)], ['a', 'b', 'c']))).toBe(at(2));
  });
  it('stops at the first unread galpi message', () => {
    expect(galpiReadThrough(state([g('a', 0), g('b', 1), g('c', 2)], ['a', 'c']))).toBe(at(0));
  });
  it('ignores my own messages', () => {
    expect(galpiReadThrough(state([g('a', 0), me, g('b', 1), g('c', 2)], ['a', 'c']))).toBe(at(0));
  });
  it('returns galpiLastReadAt when nothing new is read', () => {
    expect(galpiReadThrough({ ...state([g('a', 5)]), galpiLastReadAt: at(3) })).toBe(at(3));
    expect(galpiReadThrough(state([g('a', 5)]))).toBeNull();
  });
  it('counts messages before galpiLastReadAt as read', () => {
    expect(galpiReadThrough({ ...state([g('a', 0), g('b', 1), g('c', 2)], ['b']), galpiLastReadAt: at(0) })).toBe(at(1));
  });
});

describe('withRestoredGalpiRead — 기기에 남긴 읽은 위치 되살리기', () => {
  const base = state([]);
  it('keeps the later read time', () => {
    expect(withRestoredGalpiRead({ ...base, galpiLastReadAt: at(11) }, at(10)).galpiLastReadAt).toBe(at(11));
  });
  it('uses the stored time when none', () => {
    expect(withRestoredGalpiRead(base, at(10)).galpiLastReadAt).toBe(at(10));
  });
  it('ignores null', () => {
    expect(withRestoredGalpiRead({ ...base, galpiLastReadAt: at(11) }, null).galpiLastReadAt).toBe(at(11));
  });
});
