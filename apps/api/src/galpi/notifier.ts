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
  /** body — 주면 갈피의 말 대신 이 문장으로 알린다(잠금 화면에 보이면 안 되는 말일 때) */
  async notify(userId: string, saved: GalpiMessage, purpose = 'galpi', body?: string): Promise<void> {
    try {
      const token = await this.prisma.pushToken.findUnique({ where: { userId } });
      if (!token) return;
      const text = body ?? toMessageDto(saved, await loadRenderContext(this.prisma, userId)).text ?? '';
      const shown = [...text].length > PUSH_BODY_MAX ? `${truncateCodePoints(text, PUSH_BODY_MAX - 1)}…` : text;
      const result = await this.push.send({ to: token.token, title: '갈피', body: shown, data: { screen: 'galpi' } });
      if (result.status === 'error') this.logger.warn(`${purpose} push rejected user=${userId}`);
    } catch {
      this.logger.warn(`${purpose} push failed user=${userId}`);
    }
  }
}
