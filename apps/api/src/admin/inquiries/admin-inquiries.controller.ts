import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../../auth/decorators/public.decorator';
import { AdminJwtAuthGuard } from '../auth/admin-auth.guard';
import type { CurrentAdminData } from '../auth/admin-payload.types';
import { CurrentAdmin } from '../decorators/current-admin.decorator';
import { AdminInquiriesService, type InquiryFilter } from './admin-inquiries.service';
import { AnswerInquiryDto } from './dto/answer-inquiry.dto';

/** 문의 — 운영자만. 일반 사용자 JWT 로는 접근 불가 */
@ApiTags('admin/inquiries')
@ApiBearerAuth()
@Public() // 전역 JwtAuthGuard 우회
@UseGuards(AdminJwtAuthGuard)
@Controller('v1/admin/inquiries')
export class AdminInquiriesController {
  constructor(private readonly service: AdminInquiriesService) {}

  @Get()
  @ApiOperation({ summary: '문의 목록 — 기다리는 것은 오래된 순' })
  @ApiQuery({ name: 'status', required: false, enum: ['waiting', 'answered', 'all'] })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  list(@Query('status') status?: InquiryFilter, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    return this.service.list({ status, page: Number(page), pageSize: Number(pageSize) });
  }

  @Get(':id')
  @ApiOperation({ summary: '문의 상세 — 글, 답 받을 이메일, 계정 상태' })
  detail(@Param('id') id: string) {
    return this.service.detail(id);
  }

  @Post(':id/answer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '이메일로 답했다고 표시 — 한 번만' })
  answer(@Param('id') id: string, @Body() dto: AnswerInquiryDto, @CurrentAdmin() admin: CurrentAdminData, @Req() req: Request) {
    return this.service.answer(id, dto, admin, { ip: req.ip, userAgent: req.headers['user-agent'] });
  }
}
