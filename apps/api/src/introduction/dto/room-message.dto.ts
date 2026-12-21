import { ApiProperty } from '@nestjs/swagger';
import { IsString, MaxLength } from 'class-validator';

export class RoomMessageDto {
  @ApiProperty({ description: '앱이 만든 보낼 번호 — 다시 보내도 한 통만 남는다' })
  @IsString()
  @MaxLength(64)
  clientId!: string;

  @ApiProperty({ description: '메시지 (1~1,000자, 연락처는 가려서 저장)' })
  @IsString()
  @MaxLength(4000)
  text!: string;
}
