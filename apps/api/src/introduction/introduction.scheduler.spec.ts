import { Logger } from '@nestjs/common';
import { afterEach, beforeEach, describe, expect, it, type MockInstance, vi } from 'vitest';
import { IntroductionScheduler } from './introduction.scheduler';
import type { IntroductionService } from './introduction.service';

let warn: MockInstance<Logger['warn']>;
beforeEach(() => {
  vi.spyOn(Logger.prototype, 'log').mockImplementation(() => undefined);
  warn = vi.spyOn(Logger.prototype, 'warn').mockImplementation(() => undefined);
});
afterEach(() => vi.restoreAllMocks());

describe('소개 예약 작업', () => {
  it('앞 회차가 아직 돌면 이번 시각은 건너뛴다', async () => {
    let release!: () => void;
    const runOnce = vi.fn(() => new Promise<number>((r) => (release = () => r(0))));
    const scheduler = new IntroductionScheduler({ runOnce } as unknown as IntroductionService);
    const first = scheduler.tick();
    await scheduler.tick();
    expect(runOnce).toHaveBeenCalledTimes(1);
    release();
    await first;
  });

  it('실패해도 던지지 않고 오류 종류만 남긴다', async () => {
    const scheduler = new IntroductionScheduler({ runOnce: async () => { throw new TypeError('실명 담긴 메시지'); } } as unknown as IntroductionService);
    await scheduler.tick();
    expect(warn.mock.calls[0][0]).toBe('introduction tick failed: TypeError');
  });
});
