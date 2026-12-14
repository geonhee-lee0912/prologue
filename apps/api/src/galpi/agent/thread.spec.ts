import { describe, expect, it } from 'vitest';
import { openThread, today } from './thread';

const at = (iso: string) => new Date(iso);

describe('열린 대화 (에이전트 설계 9장)', () => {
  it('60분 공백이면 대화가 닫힌 것으로 본다', () => {
    const state = { threadOpener: 'galpi' as const, threadAt: at('2026-12-13T03:00:00Z') };
    expect(openThread(state, at('2026-12-13T03:59:59Z'))).toBe('galpi');
    expect(openThread(state, at('2026-12-13T04:00:00Z'))).toBeNull();
  });

  it('연 쪽이 없으면 닫혀 있다', () => {
    expect(openThread({ threadOpener: null, threadAt: at('2026-12-13T03:00:00Z') }, at('2026-12-13T03:01:00Z'))).toBeNull();
    expect(openThread({ threadOpener: 'user', threadAt: null }, at('2026-12-13T03:01:00Z'))).toBeNull();
  });
});

describe('하루 칸 (한국 날짜)', () => {
  it('한국 날짜가 바뀌면 하루 횟수를 0 으로 돌린다', () => {
    const state = { dayKey: '2026-12-13', dayBatches: 7, dayFreeUsed: 3 };
    expect(today(state, at('2026-12-13T14:59:59Z'))).toEqual(state);
    expect(today(state, at('2026-12-13T15:00:00Z'))).toEqual({ dayKey: '2026-12-14', dayBatches: 0, dayFreeUsed: 0 });
  });

  it('처음이면 오늘 날짜로 0 부터', () => {
    expect(today({ dayKey: null, dayBatches: 0, dayFreeUsed: 0 }, at('2026-12-13T03:00:00Z'))).toEqual({
      dayKey: '2026-12-13',
      dayBatches: 0,
      dayFreeUsed: 0,
    });
  });
});
