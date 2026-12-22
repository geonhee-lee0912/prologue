import { Body, Controller, Get, HttpCode, HttpStatus, Param, Post, Put } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { IntroductionStandingDto, LetterDto, LettersDto, LetterStoryChangeInput } from '@prologue/shared';
import { CurrentUser } from '../auth/decorators/current-user.decorator';
import type { CurrentUserData } from '../auth/types/jwt-payload';
import { LeadWithStoryDto } from './dto/lead-with-story.dto';
import { LetterAnswerDto } from './dto/letter-answer.dto';
import { LetterPauseDto } from './dto/letter-pause.dto';
import { LetterStoryDto } from './dto/letter-story.dto';
import { NoShowAppealDto } from './dto/no-show-appeal.dto';
import { LettersService } from './letters.service';

/**
 * 편지 — 소개 엔진과 편지 설계 3·5·6장. 본인 편지만, 남의 편지 ID 는 찾을 수 없음.
 * 화면: 갈피 대화방의 편지 카드, 편지 화면
 */
@ApiTags('letters')
@ApiBearerAuth()
@Controller('v1/letters')
export class LettersController {
  constructor(private readonly letters: LettersService) {}

  @Get()
  @ApiOperation({ summary: '내 편지 — 열린·연결된 편지와 닫힌 지 하루 안의 편지(닫힘만)' })
  list(@CurrentUser() user: CurrentUserData): Promise<LettersDto> {
    return this.letters.list(user.userId);
  }

  @Put('pause')
  @ApiOperation({ summary: '소개 쉬기 켜기·끄기' })
  pause(@CurrentUser() user: CurrentUserData, @Body() dto: LetterPauseDto): Promise<{ paused: boolean }> {
    return this.letters.setPaused(user.userId, dto.paused);
  }

  @Put('lead-with-story')
  @ApiOperation({ summary: '상대에게 가는 내 편지에서 이야기 먼저 보여 주기 켜기·끄기' })
  leadWithStory(@CurrentUser() user: CurrentUserData, @Body() dto: LeadWithStoryDto): Promise<{ leadWithStory: boolean }> {
    return this.letters.setLeadWithStory(user.userId, dto.on);
  }

  @Post('no-show-appeal')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '만남에 관한 안내에 사정 보내기 — 한 번만, 안내가 놓인 때부터 3일 안에' })
  noShowAppeal(@CurrentUser() user: CurrentUserData, @Body() dto: NoShowAppealDto): Promise<IntroductionStandingDto> {
    return this.letters.sendNoShowAppeal(user.userId, dto.text);
  }

  @Post(':id/sharing')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '프로필 공개 허락' })
  share(@CurrentUser() user: CurrentUserData, @Param('id') id: string): Promise<LetterDto> {
    return this.letters.share(user.userId, id);
  }

  @Put(':id/stories/:storyId')
  @ApiOperation({ summary: '내 이야기 담기·빼기·되돌리기 (새 이야기는 새 storyId)' })
  story(@CurrentUser() user: CurrentUserData, @Param('id') id: string, @Param('storyId') storyId: string, @Body() dto: LetterStoryDto): Promise<LetterDto> {
    const change: LetterStoryChangeInput = dto.kind === 'approve' ? { kind: 'approve', text: dto.text ?? '' } : { kind: dto.kind };
    return this.letters.changeStory(user.userId, id, storyId, change);
  }

  @Post(':id/block')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '편지 상대 차단 — 편지 번호로. 편지는 양쪽 모두 닫히고 다시 소개되지 않는다' })
  block(@CurrentUser() user: CurrentUserData, @Param('id') id: string): Promise<LetterDto> {
    return this.letters.block(user.userId, id);
  }

  @Post(':id/answer')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({ summary: '수락·넘기기 — 수락은 양쪽 공개 허락 뒤에만' })
  answer(@CurrentUser() user: CurrentUserData, @Param('id') id: string, @Body() dto: LetterAnswerDto): Promise<LetterDto> {
    return this.letters.answer(user.userId, id, dto.answer === 'accept' ? { answer: 'accept' } : { answer: 'pass', reason: dto.reason });
  }
}
