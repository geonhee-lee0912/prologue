import { ApiProperty } from '@nestjs/swagger';
import { SUSPENSION_REASON_KEYS, type SuspensionReason } from '@prologue/shared';
import { IsEnum, IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class SetUserStatusDto {
  @ApiProperty({ enum: ['active', 'suspended'] })
  @IsEnum(['active', 'suspended'])
  status!: 'active' | 'suspended';

  @ApiProperty({ required: false, enum: SUSPENSION_REASON_KEYS, description: '정지할 때 꼭 고른다. 본인에게 큰 갈래로 보인다' })
  @IsOptional()
  @IsIn(SUSPENSION_REASON_KEYS)
  suspensionReason?: SuspensionReason;

  @ApiProperty({ required: false, description: '운영자 메모 (감사 로그에만 기록)' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
