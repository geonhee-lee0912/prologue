import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';

export class NoShowAppealDto {
  @ApiProperty({ description: '사정 — 500자까지. 민감정보와 연락처는 가려서 저장한다' })
  @IsString()
  @MaxLength(2000)
  text!: string;
}
