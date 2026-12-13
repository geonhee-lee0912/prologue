import { Inject, Injectable, Logger } from '@nestjs/common';
import type { GalpiMessage } from '@prisma/client';
import { PUSH_PROVIDER, type PushProvider } from '@prologue/shared';
import { PrismaService } from '../prisma/prisma.service';
import { loadRenderContext, toMessageDto } from './messages';
import { truncateCodePoints } from './text';

/** 잠금화면 알림 본문 길이 (글자 수) */
const PUSH_BODY_MAX = 80;

/** 갈피 말을 푸시로 알린다 — 먼저 말 걸기와 늦게 보낸 답 */
@Injectable()
export class GalpiNotifier {
  private readonly logger = new Logger(GalpiNotifier.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(PUSH_PROVIDER) private readonly push: PushProvider,
  ) {}

  /** 잠금화면 문구는 티 나지 않게 — 제목은 "갈피", 본문은 갈피의 말 (AI 엔진 문서 7장, IA 3.11). 알림이 실패해도 대화방의 말은 남는다 */
  async notify(userId: string, saved: GalpiMessage, purpose = 'galpi'): Promise<void> {
    try {
      const token = await this.prisma.pushToken.findUnique({ where: { userId } });
      if (!token) return;
      const text = toMessageDto(saved, await loadRenderContext(this.prisma, userId)).text ?? '';
      const body = [...text].length > PUSH_BODY_MAX ? `${truncateCodePoints(text, PUSH_BODY_MAX - 1)}…` : text;
      const result = await this.push.send({ to: token.token, title: '갈피', body, data: { screen: 'galpi' } });
      if (result.status === 'error') this.logger.warn(`${purpose} push rejected user=${userId}`);
    } catch {
      this.logger.warn(`${purpose} push failed user=${userId}`);
    }
  }
}
