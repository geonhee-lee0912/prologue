import { ApiProperty } from '@nestjs/swagger';
import type { SignupProfile } from '@prologue/shared';
import { ArrayMaxSize, IsArray, IsBoolean, IsObject, IsString } from 'class-validator';

export class SaveBasicProfileDto {
  @ApiProperty({ description: '앱의 기본 프로필(사진 제외). 항목 검사는 공유 profileIssues 가 한다', type: Object })
  @IsObject()
  profile!: Omit<SignupProfile, 'photos'>;

  @ApiProperty({ description: '올린 사진 ID — 이 순서가 대표·순서가 되고 빠진 내 사진은 지운다', type: [String] })
  @IsArray()
  @ArrayMaxSize(6)
  @IsString({ each: true })
  photoIds!: string[];

  @ApiProperty({ description: '프로필 종교 항목 동의' })
  @IsBoolean()
  religionConsent!: boolean;

  @ApiProperty({ description: '프로필 정치 성향 항목 동의' })
  @IsBoolean()
  politicalViewConsent!: boolean;
}
