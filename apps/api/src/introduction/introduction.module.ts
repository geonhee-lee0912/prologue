import { Module } from '@nestjs/common';
import { GalpiModule } from '../galpi/galpi.module';
import { ConductService } from './conduct.service';
import { IntroductionScheduler } from './introduction.scheduler';
import { IntroductionService } from './introduction.service';
import { LetterPhotosController } from './letter-photos.controller';
import { LettersController } from './letters.controller';
import { LettersService } from './letters.service';
import { RoomsController } from './rooms.controller';
import { RoomsService } from './rooms.service';

/**
 * 소개 엔진과 편지 — docs/superpowers/specs/2026-12-21-소개-엔진과-편지-design.md
 * PrismaService·LLM_PROVIDER·PUSH_PROVIDER·ConfigService 는 전역 모듈에서 온다
 */
@Module({
  imports: [GalpiModule],
  controllers: [LettersController, LetterPhotosController, RoomsController],
  providers: [ConductService, IntroductionService, IntroductionScheduler, LettersService, RoomsService],
})
export class IntroductionModule {}
