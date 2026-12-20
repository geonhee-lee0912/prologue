import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class LetterPauseDto {
  @ApiProperty({ description: '소개 쉬기 — 켜면 짝 찾기에서 빠진다' })
  @IsBoolean()
  paused!: boolean;
}
