import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { Public } from '../../auth/decorators/public.decorator';
import { AdminJwtAuthGuard } from '../auth/admin-auth.guard';
import type { CurrentAdminData } from '../auth/admin-payload.types';
import { CurrentAdmin } from '../decorators/current-admin.decorator';
import { AdminNoShowService, type NoShowAppealFilter } from './admin-no-show.service';
import { DecideNoShowDto } from './dto/decide-no-show.dto';

/** 만남 소명 — 운영자만 (무시·노쇼·기다림 설계 5.2). 일반 사용자 JWT 로는 접근 불가 */
@ApiTags('admin/no-show-appeals')
@ApiBearerAuth()
@Public() // 전역 JwtAuthGuard 우회
@UseGuards(AdminJwtAuthGuard)
@Controller('v1/admin/no-show-appeals')
export class AdminNoShowController {
  constructor(private readonly service: AdminNoShowService) {}

  @Get()
  @ApiOperation({ summary: '만남 소명 목록 — 기다리는 것은 오래된 순' })
  @ApiQuery({ name: 'status', required: false, enum: ['waiting', 'decided', 'all'] })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'pageSize', required: false, type: Number })
  list(@Query('status') status?: NoShowAppealFilter, @Query('page') page?: string, @Query('pageSize') pageSize?: string) {
    return this.service.list({ status, page: Number(page), pageSize: Number(pageSize) });
  }

  @Get(':id')
  @ApiOperation({ summary: '만남 소명 상세 — 사정, 약속 날짜, 본인 참석 답, 지난 안내' })
  detail(@Param('id') id: string) {
    return this.service.detail(id);
  }

  @Post(':id/decide')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '만남 소명 결정 — 한 번만' })
  decide(@Param('id') id: string, @Body() dto: DecideNoShowDto, @CurrentAdmin() admin: CurrentAdminData, @Req() req: Request) {
    return this.service.decide(id, dto, admin, { ip: req.ip, userAgent: req.headers['user-agent'] });
  }
}
