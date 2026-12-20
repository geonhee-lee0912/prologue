import { Module } from '@nestjs/common';
import { GalpiModule } from '../galpi/galpi.module';
import { IntroductionScheduler } from './introduction.scheduler';
import { IntroductionService } from './introduction.service';

/**
 * 소개 엔진과 편지 — docs/superpowers/specs/2026-12-21-소개-엔진과-편지-design.md
 * PrismaService·LLM_PROVIDER·PUSH_PROVIDER·ConfigService 는 전역 모듈에서 온다
 */
@Module({
  imports: [GalpiModule],
  providers: [IntroductionService, IntroductionScheduler],
})
export class IntroductionModule {}
