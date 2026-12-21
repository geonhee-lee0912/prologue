import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';

/** 약속 보내기 — 길이·장소 번호·시각은 서비스가 다시 본다 (약속과 만남 설계 6장) */
export class RoomAppointmentDto {
  @ApiProperty({ description: '앱이 만든 보낼 번호 — 다시 보내도 카드 한 장' })
  @IsString()
  @MaxLength(64)
  clientId!: string;

  @ApiProperty({ description: '약속 시각 (ISO)' })
  @IsString()
  @MaxLength(40)
  when!: string;

  @ApiProperty({ description: '장소 (1~60자, 연락처는 가려서 저장)' })
  @IsString()
  @MaxLength(400)
  place!: string;

  @ApiPropertyOptional({ description: '주소 (120자까지)' })
  @IsOptional()
  @IsString()
  @MaxLength(400)
  address?: string;

  @ApiPropertyOptional({ description: '예시 장소 번호' })
  @IsOptional()
  @IsString()
  @MaxLength(128)
  venueId?: string;

  @ApiPropertyOptional({ description: '답하는 약속 번호 — 받은 제안이나 확정 약속에 다른 날 제안' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  replyTo?: string;

  @ApiPropertyOptional({ description: '고치는 내 제안 번호' })
  @IsOptional()
  @IsString()
  @MaxLength(64)
  editOf?: string;
}

export class RoomAppointmentDeclineDto {
  @ApiProperty({ description: '거절 문장의 보낼 번호' })
  @IsString()
  @MaxLength(64)
  clientId!: string;
}
