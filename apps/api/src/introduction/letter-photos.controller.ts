import { Controller, Get, Header, Param, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Public } from '../auth/decorators/public.decorator';
import { LettersService } from './letters.service';

/**
 * 편지 속 상대 사진 — 앱의 사진 주소로 쓴다(로그인 없이). 표가 편지·쪽·순서·기한을 증명한다.
 * 저장소 주소로 넘기지 않고 직접 보낸다 — 넘기면 경로(사용자 내부 ID)가 다시 드러난다
 */
@ApiTags('letters')
@Public()
@Controller('v1/letter-photos')
export class LetterPhotosController {
  constructor(private readonly letters: LettersService) {}

  @Get(':token')
  @Header('Cache-Control', 'private, max-age=300')
  @ApiOperation({ summary: '편지 속 상대 사진 한 장 — 편지가 살아 있고 둘 다 공개를 허락했을 때만' })
  async photo(@Param('token') token: string): Promise<StreamableFile> {
    const file = await this.letters.photo(token);
    return new StreamableFile(file.bytes, { type: file.contentType });
  }
}
