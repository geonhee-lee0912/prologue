import { Module } from '@nestjs/common';
import { OnboardingModule } from '../onboarding/onboarding.module';
import { PhotosModule } from '../photos/photos.module';
import { BasicProfileController } from './basic-profile.controller';
import { BasicProfileService } from './basic-profile.service';
import { ProfileController } from './profile.controller';
import { ProfileService } from './profile.service';

@Module({
  imports: [OnboardingModule, PhotosModule],
  controllers: [ProfileController, BasicProfileController],
  providers: [ProfileService, BasicProfileService],
})
export class ProfileModule {}
