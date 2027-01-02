import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { AdminModule } from './admin/admin.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/jwt-auth.guard';
import { ContactExchangesModule } from './contact-exchanges/contact-exchanges.module';
import { AllExceptionsFilter } from './common/exceptions/all-exceptions.filter';
import { ResponseInterceptor } from './common/interceptors/response.interceptor';
import { LoggerModule } from './common/logger/logger.module';
import { GalpiModule } from './galpi/galpi.module';
import { HealthModule } from './health/health.module';
import { InfraModule } from './infra/infra.module';
import { InquiriesModule } from './inquiries/inquiries.module';
import { IntroductionModule } from './introduction/introduction.module';
import { OnboardingModule } from './onboarding/onboarding.module';
import { PhotosModule } from './photos/photos.module';
import { PrismaModule } from './prisma/prisma.module';
import { ProfileModule } from './profile/profile.module';
import { SafetyModule } from './safety/safety.module';
import { SupabaseModule } from './supabase/supabase.module';
import { UsersModule } from './users/users.module';
import { VerificationModule } from './verification/verification.module';
import { VenueFeedbackController } from './venue-feedback/venue-feedback.controller';
import { VenueFeedbackService } from './venue-feedback/venue-feedback.service';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, envFilePath: '.env' }),
    LoggerModule,
    ThrottlerModule.forRoot([{ ttl: 60_000, limit: 60 }]),
    ScheduleModule.forRoot(),
    PrismaModule,
    SupabaseModule,
    InfraModule,
    AuthModule,
    HealthModule,
    UsersModule,
    ProfileModule,
    PhotosModule,
    VerificationModule,
    OnboardingModule,
    ContactExchangesModule,
    SafetyModule,
    GalpiModule,
    IntroductionModule,
    InquiriesModule,
    AdminModule,
  ],
  controllers: [VenueFeedbackController],
  providers: [
    VenueFeedbackService,
    // 순서 중요: ThrottlerGuard 가 먼저 → 인증 가드가 나중
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
  ],
})
export class AppModule {}
