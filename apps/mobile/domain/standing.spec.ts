import { describe, expect, it } from 'vitest';
import { GALPI_COPY } from '@prologue/shared';
import { appealTooLate, lastConductNote, noShowView, slowedUntil } from './standing';

const NOW = new Date('2026-12-28T05:00:00.000Z');
const later = '2026-12-31T01:00:00.000Z';
const past = '2026-12-27T01:00:00.000Z';
const mock = { noShowReports: [{ partnerId: 'a', at: '2026-12-26T00:00:00.000Z' }, { partnerId: 'b', at: '2026-12-27T00:00:00.000Z' }], noShowAppeal: null };
const server = (noShow: unknown, slowed: string | null = null) =>
  ({ ...mock, serverLetters: true, serverStanding: { slowedUntil: slowed, noShow, leadWithStory: false } }) as Parameters<typeof noShowView>[0];

describe('소개 상태 보기 (무시·노쇼·기다림 설계 9장)', () => {
  it('예시 계정은 지금까지의 계산을 쓴다', () => {
    expect(noShowView({ ...mock, serverLetters: false, serverStanding: null }, NOW).kind).toBe('notice');
  });

  it('서버 계정은 서버의 상태만 쓴다', () => {
    expect(noShowView(server(null), NOW)).toEqual({ kind: 'none' });
    expect(noShowView(server({ stage: 'notice', pauseFrom: later }), NOW)).toEqual({ kind: 'notice', pauseFrom: Date.parse(later) });
    expect(noShowView(server({ stage: 'notice', pauseFrom: later, appealRejected: true }), NOW)).toEqual({ kind: 'notice', pauseFrom: Date.parse(later), appealRejected: true });
    expect(noShowView(server({ stage: 'reviewing' }), NOW)).toEqual({ kind: 'reviewing' });
    expect(noShowView(server({ stage: 'paused', until: later }), NOW)).toEqual({ kind: 'paused', until: Date.parse(later) });
    expect(noShowView(server({ stage: 'accepted' }), NOW)).toEqual({ kind: 'accepted' });
  });

  it('받아 둔 뒤 때가 지났으면 — 안내는 멈춤으로, 멈춤은 끝난다', () => {
    expect(noShowView(server({ stage: 'notice', pauseFrom: past }), NOW)).toEqual({ kind: 'paused', until: Date.parse(past) + 30 * 86_400_000 });
    expect(noShowView(server({ stage: 'paused', until: past }), NOW)).toEqual({ kind: 'none' });
  });

  it('상태가 없는 옛 서버의 응답이면 안내도 줄도 없다', () => {
    const old = { ...mock, serverLetters: true, serverStanding: null };
    expect(noShowView(old, NOW)).toEqual({ kind: 'none' });
    expect(slowedUntil(old, NOW)).toBeNull();
  });

  it('갈피가 새로 말한 안내를 찾는다 — 상태를 다시 받을 때', () => {
    const say = (id: string, text: string, from: 'me' | 'galpi' = 'galpi') => ({ id, kind: 'text' as const, from, text, at: past });
    const { noShowNotice, appealResult } = GALPI_COPY.conduct;
    expect(lastConductNote([say('1', '안녕'), say('2', noShowNotice, 'me')])).toBeUndefined();
    expect(lastConductNote([say('1', noShowNotice), say('2', appealResult), say('3', '네')])).toBe('2');
  });

  it('보내지 못한 사정이 남은 채 때가 지났으면 쓴 글을 남기고 알린다', () => {
    expect(appealTooLate({ kind: 'paused', until: 1 }, '사정')).toBe(true);
    expect(appealTooLate({ kind: 'none' }, '사정')).toBe(true);
    expect(appealTooLate({ kind: 'paused', until: 1 }, ' ')).toBe(false);
    expect(appealTooLate({ kind: 'notice', pauseFrom: 1 }, '사정')).toBe(false);
    expect(appealTooLate({ kind: 'reviewing' }, '사정')).toBe(false);
  });

  it('편지가 준 동안만 끝나는 날을 준다 — 서버 계정만', () => {
    expect(slowedUntil(server(null, later), NOW)?.toISOString()).toBe(later);
    expect(slowedUntil(server(null, past), NOW)).toBeNull();
    expect(slowedUntil({ ...server(null, later), serverLetters: false }, NOW)).toBeNull();
  });
});
