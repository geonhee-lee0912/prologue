import { Body, Controller, Get, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { CurrentUserData } from '../auth/types/jwt-payload';
import { BasicProfileService } from './basic-profile.service';
import { SaveBasicProfileDto } from './dto/basic-profile.dto';
import { IntroductionCriteriaDto } from './dto/introduction-criteria.dto';

/** 가입 연결 설계 2026-12-19 6.4 — 기본 프로필과 소개 기준 */
@ApiTags('profile')
@ApiBearerAuth()
@Controller('v1/me')
export class BasicProfileController {
  constructor(private readonly basicProfile: BasicProfileService) {}

  @Get('basic-profile')
  @ApiOperation({ summary: '내 기본 프로필 — 본인이 적은 칸과 사진(순서대로)' })
  async get(@CurrentUser() user: CurrentUserData) {
    return this.basicProfile.get(user.userId);
  }

  @Put('basic-profile')
  @ApiOperation({ summary: '기본 프로필 저장 — 필수 항목이 다 차면 가입이 끝난다' })
  async save(@CurrentUser() user: CurrentUserData, @Body() dto: SaveBasicProfileDto) {
    return this.basicProfile.save(user.userId, dto);
  }

  @Put('introduction-criteria')
  @ApiOperation({ summary: '소개 기준(상대 성별·나이·만남 지역·먼 거리)만 저장' })
  async saveCriteria(@CurrentUser() user: CurrentUserData, @Body() dto: IntroductionCriteriaDto) {
    return this.basicProfile.saveCriteria(user.userId, dto);
  }
}
