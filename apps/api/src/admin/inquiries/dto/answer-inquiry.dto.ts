import { ApiProperty } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

export class AnswerInquiryDto {
  @ApiProperty({ required: false, description: '운영자 메모 — 사용자에게 보이지 않는다' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  memo?: string;
}
