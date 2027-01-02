import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import { Public } from '../auth/decorators/public.decorator';
import type { CurrentUserData } from '../auth/types/jwt-payload';
import { CreateInquiryDto, CreateSignedOutInquiryDto } from './dto/create-inquiry.dto';
import { InquiriesService } from './inquiries.service';

@ApiTags('inquiries')
@Controller('v1/inquiries')
export class InquiriesController {
  constructor(private readonly service: InquiriesService) {}

  @Post()
  @ApiBearerAuth()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: '서비스 이용 문의 — 소개 결정 설명 요청도 이것으로 받는다' })
  create(@CurrentUser() user: CurrentUserData, @Body() { kind, ...input }: CreateInquiryDto): Promise<void> {
    return this.service.create(user.userId, kind, input);
  }

  @Post('signed-out')
  @Public()
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: '정지돼 로그인하지 못한 사람의 문의 — 로그인을 거절하면서 준 확인표로 보낸다' })
  createSignedOut(@Body() dto: CreateSignedOutInquiryDto): Promise<void> {
    return this.service.createWithPass(dto);
  }
}
