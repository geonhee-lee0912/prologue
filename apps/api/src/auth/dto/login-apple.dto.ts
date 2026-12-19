import { ApiProperty } from '@nestjs/swagger';
import { IsNotEmpty, IsString } from 'class-validator';

export class LoginAppleDto {
  @ApiProperty({ description: 'Apple 로그인 신원 토큰 (identityToken)' })
  @IsString()
  @IsNotEmpty()
  appleIdentityToken!: string;
}
