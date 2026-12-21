import { Injectable, Logger } from '@nestjs/common';
import { Cron } from '@nestjs/schedule';
import { IntroductionService } from './introduction.service';

/** 소개 회차 — 매시 5분(한국 시간). 갈피 먼저 말 걸기(정각)와 겹치지 않게 (소개 엔진과 편지 설계 4.3) */
@Injectable()
export class IntroductionScheduler {
  private readonly logger = new Logger(IntroductionScheduler.name);
  private busy = false;

  constructor(private readonly introductions: IntroductionService) {}

  @Cron('5 * * * *', { name: 'introduction-hourly', timeZone: 'Asia/Seoul' })
  async tick(): Promise<void> {
    if (this.busy) return;
    this.busy = true;
    try {
      const sent = await this.introductions.runOnce();
      if (sent > 0) this.logger.log(`introduction letters=${sent}`);
    } catch (error) {
      // 오류 종류만 — 메시지에 사용자 정보가 섞일 수 있다 (CLAUDE.md 10.3)
      this.logger.warn(`introduction tick failed: ${error instanceof Error ? error.name : typeof error}`);
    } finally {
      this.busy = false;
    }
  }
}
