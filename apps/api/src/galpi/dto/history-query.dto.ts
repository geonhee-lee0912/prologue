import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsInt, IsOptional, IsString, Max, MaxLength, Min } from 'class-validator';

export class GalpiHistoryQueryDto {
  @ApiProperty({ required: false, description: '이 메시지보다 앞의 기록을 본다' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  before?: string;

  @ApiProperty({ required: false, description: '이 메시지 뒤의 말을 오래된 순으로 본다 — 앱의 짧은 주기 조회' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  after?: string;

  @ApiProperty({ required: false, minimum: 1, maximum: 100, default: 50 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(100)
  limit?: number;
}
