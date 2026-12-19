import { ApiProperty } from '@nestjs/swagger';
import { IsIn, IsOptional, IsString } from 'class-validator';

export class StartIdentityDto {
  @ApiProperty({ description: '가입을 시작한 계정 — 비우면 휴대폰 가입', enum: ['kakao', 'apple'], required: false })
  @IsOptional()
  @IsIn(['kakao', 'apple'])
  provider?: 'kakao' | 'apple';

  @ApiProperty({ description: 'provider 의 토큰 (카카오 access token 또는 Apple 신원 토큰)', required: false })
  @IsOptional()
  @IsString()
  token?: string;

  @ApiProperty({ description: '예전 앱 호환 — provider=kakao, token 과 같다', required: false })
  @IsOptional()
  @IsString()
  kakaoAccessToken?: string;
}
