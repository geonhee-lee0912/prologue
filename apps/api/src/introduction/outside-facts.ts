import { Injectable } from '@nestjs/common';
import type { OutsideFacts, OutsideFactsSource } from '../galpi/agent/outside-facts';
import { PrismaService } from '../prisma/prisma.service';
import { loadConduct } from './conduct-facts';
import { caseStage, lastHardMoment } from './conduct-rules';

/**
 * 갈피가 구독 이야기를 쉬는 "힘든 순간" — 남아 있는 편지·약속·안내에서 읽는다 (무시·노쇼·기다림 설계 7장).
 * 구독 여부는 결제 작업까지 모름
 */
@Injectable()
export class RecordedOutsideFacts implements OutsideFactsSource {
  constructor(private readonly prisma: PrismaService) {}

  async forUser(userId: string, now = new Date()): Promise<OutsideFacts> {
    const [conducts, told] = await Promise.all([
      loadConduct(this.prisma, [userId]),
      this.prisma.appointmentSide.findMany({ where: { userId, attendance: 'noShow' } }),
    ]);
    const { facts, cases } = conducts.get(userId)!;
    const moments = [
      lastHardMoment(facts, userId),
      ...told.map((s) => s.answeredAt),
      // 안내 중과 멈춘 동안은 계속 힘든 순간이다
      ...cases.map((c) => (['notice', 'reviewing', 'paused'].includes(caseStage(c, now)?.stage ?? '') ? now : c.noticedAt)),
    ].filter((d): d is Date => d !== null);
    return { member: null, trialActive: false, lastHardMomentAt: moments.length ? new Date(Math.max(...moments.map((d) => d.getTime()))) : null };
  }
}
