import { ApiProperty } from '@nestjs/swagger';
import { ArrayMaxSize, IsArray, IsBoolean, IsIn, IsString, MaxLength } from 'class-validator';

export class IntroductionCriteriaDto {
  @ApiProperty({ description: "'여성'·'남성' 또는 비움(반대 성별)" })
  @IsIn(['', '여성', '남성'])
  targetGender!: string;

  @ApiProperty() @IsBoolean() anyAge!: boolean;
  @ApiProperty() @IsString() @MaxLength(3) minAge!: string;
  @ApiProperty() @IsString() @MaxLength(3) maxAge!: string;

  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(20)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  meetingAreas!: string[];

  @ApiProperty() @IsString() @MaxLength(40) longDistance!: string;
}
