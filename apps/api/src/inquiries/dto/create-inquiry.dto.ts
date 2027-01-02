import { ApiProperty } from '@nestjs/swagger';
import { POLICY, type InquiryInput, type SignedInInquiryKind } from '@prologue/shared';
import { IsIn, IsString, MaxLength } from 'class-validator';

class InquiryDto implements InquiryInput {
  @ApiProperty({ description: '문의 내용. 민감정보와 연락처는 가려서 저장한다' })
  @IsString()
  @MaxLength(POLICY.inquiry.maxChars)
  body!: string;

  @ApiProperty({ description: '답을 받을 이메일 — 답할 때만 쓴다' })
  @IsString()
  @MaxLength(260)
  email!: string;
}

export class CreateInquiryDto extends InquiryDto {
  @ApiProperty({ enum: ['service'], description: '소개 결정 설명 요청도 이것으로 받는다' })
  @IsIn(['service'])
  kind!: SignedInInquiryKind;
}

export class CreateSignedOutInquiryDto extends InquiryDto {
  @ApiProperty({ description: '로그인을 거절하면서 준 확인표 — 누구의 어떤 문의인지 담겨 있다' })
  @IsString()
  @MaxLength(2000)
  pass!: string;
}
