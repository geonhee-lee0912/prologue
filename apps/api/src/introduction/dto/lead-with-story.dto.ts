import { ApiProperty } from '@nestjs/swagger';
import { IsBoolean } from 'class-validator';

export class LeadWithStoryDto {
  @ApiProperty({ description: '켜면 상대가 받는 편지에서 이야기가 사진보다 먼저 보인다' })
  @IsBoolean()
  on!: boolean;
}
