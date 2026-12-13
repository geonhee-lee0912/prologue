import { ApiProperty } from '@nestjs/swagger';
import { POLICY } from '@prologue/shared';
import { IsBoolean, IsOptional, IsString, Matches, MaxLength } from 'class-validator';

export class SendGalpiMessageDto {
  @ApiProperty({ description: '갈피에게 하는 말. "다른 얘기 할래요"를 누르면 빈 문자열', maxLength: POLICY.galpi.maxUserMessageLength })
  @IsString()
  @MaxLength(POLICY.galpi.maxUserMessageLength)
  text!: string;

  @ApiProperty({ required: false, description: '"다른 얘기 할래요"를 눌렀다 — 턴으로 세지 않는다' })
  @IsOptional()
  @IsBoolean()
  skipped?: boolean;

  @ApiProperty({ description: '앱이 말마다 만드는 id — 다시 보내도(재시도·동시) 한 번만 저장한다', maxLength: 64 })
  @IsString()
  @MaxLength(64)
  @Matches(/^[A-Za-z0-9_-]+$/)
  clientId!: string;
}
