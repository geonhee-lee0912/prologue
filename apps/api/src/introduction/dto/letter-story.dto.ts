import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString, MaxLength } from 'class-validator';

export class LetterStoryDto {
  @ApiProperty({ enum: ['approve', 'omit', 'undo'] })
  @IsIn(['approve', 'omit', 'undo'])
  kind!: 'approve' | 'omit' | 'undo';

  @ApiPropertyOptional({ description: 'approve 일 때 담을 글' })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  text?: string;
}
