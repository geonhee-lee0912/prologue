import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEnum, IsOptional, IsString, MaxLength } from 'class-validator';
import { REPORT_TYPES, type ReportTypeEnum } from '../../safety/dto/create-report.dto';

export class RoomReportDto {
  @ApiProperty({ enum: REPORT_TYPES, description: '신고 사유' })
  @IsEnum(REPORT_TYPES)
  reportType!: ReportTypeEnum;

  @ApiPropertyOptional({ description: '상세 설명 (운영자 전용, 사용자 공개 금지)' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;
}
