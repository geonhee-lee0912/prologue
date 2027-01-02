import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class DecideNoShowDto {
  @ApiProperty({ enum: ['accept', 'reject'], description: 'accept: 멈추지 않음 · reject: 예정대로 30일 멈춤' })
  @IsIn(['accept', 'reject'])
  decision!: 'accept' | 'reject';

  @ApiProperty({ required: false, description: '운영자 메모 — 사용자에게 보이지 않는다' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  memo?: string;
}
