import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class LetterAnswerDto {
  @ApiProperty({ enum: ['accept', 'pass'] })
  @IsIn(['accept', 'pass'])
  answer!: 'accept' | 'pass';

  @ApiPropertyOptional({ description: '넘긴 이유 — 서고에만 남는다. 상대에게 가지 않는다' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  reason?: string;
}
