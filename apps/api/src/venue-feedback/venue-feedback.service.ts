import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { isVenueFeedbackInput, isVenueFeedbackTag, normalizeVenueFeedbackNote, venueSummaryFromCounts } from '@prologue/shared';
import type { OwnVenueVisitsDto, VenueFeedbackInput, VenueFeedbackTag } from '@prologue/shared';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class VenueFeedbackService {
  constructor(private readonly prisma: PrismaService) {}

  private eligibleVisit(reviewerId: string, appointmentId: string) {
    return {
      reviewerId, appointmentId, visitedAt: { lte: new Date() },
      reviewer: { status: 'active' as const, auth: { identityVerified: true } },
    };
  }

  /** 적용 전·일시 장애 응답에 DB 오류의 인자나 방문 식별자가 담기지 않게 한다. */
  private async query<T>(operation: Promise<T>): Promise<T> {
    try {
      return await operation;
    } catch {
      throw new ServiceUnavailableException('장소 후기를 지금 불러올 수 없어요.');
    }
  }

  /** 내 후기 자리 — 대화방이 목록에서 사라져도(나감·차단) 후기를 남길 수 있게 (약속과 만남 리뷰 12-21) */
  async visits(reviewerId: string): Promise<OwnVenueVisitsDto> {
    const rows = await this.query(this.prisma.verifiedVenueVisit.findMany({
      where: { reviewerId, visitedAt: { lte: new Date() }, reviewer: { status: 'active', auth: { identityVerified: true } } },
      select: { appointmentId: true, venueId: true, visitedAt: true }, orderBy: { visitedAt: 'desc' }, take: 50,
    }));
    return { visits: rows.map((r) => ({ appointmentId: r.appointmentId, venueId: r.venueId, visitedAt: r.visitedAt.toISOString() })) };
  }

  async own(reviewerId: string, appointmentId: string): Promise<VenueFeedbackInput | null> {
    const row = await this.query(this.prisma.verifiedVenueVisit.findFirst({
      where: this.eligibleVisit(reviewerId, appointmentId),
      select: { tags: true, useForRecommendations: true, note: true },
    }));
    if (!row) throw new NotFoundException('후기를 남길 수 있는 약속을 찾을 수 없어요.');
    const ownFeedback = {
      tags: row.tags, useForRecommendations: row.useForRecommendations,
      ...(row.note ? { note: row.note } : {}),
    };
    return isVenueFeedbackInput(ownFeedback) ? ownFeedback : null;
  }

  async save(reviewerId: string, appointmentId: string, input: unknown): Promise<VenueFeedbackInput> {
    if (!isVenueFeedbackInput(input)) throw new BadRequestException('장소 후기의 입력 내용을 확인해 주세요.');
    const note = input.note === undefined ? undefined : normalizeVenueFeedbackNote(input.note);
    const fields = { tags: input.tags, useForRecommendations: input.useForRecommendations };
    const result = await this.query(this.prisma.verifiedVenueVisit.updateMany({
      where: this.eligibleVisit(reviewerId, appointmentId),
      data: { ...fields, ...(note === undefined ? {} : { note: note || null }) },
    }));
    if (!result.count) throw new NotFoundException('후기를 남길 수 있는 약속을 찾을 수 없어요.');
    return { ...fields, ...(note ? { note } : {}) };
  }

  async remove(reviewerId: string, appointmentId: string): Promise<null> {
    // 사용 제한 뒤에도 본인의 후기를 지울 수 있다. 행이 없어도 같은 응답을 준다.
    await this.query(this.prisma.verifiedVenueVisit.updateMany({
      where: { reviewerId, appointmentId },
      data: { tags: [], useForRecommendations: false, note: null },
    }));
    return null;
  }

  async summary(venueId: string) {
    // 지점별 한 번의 스냅샷으로 집계하고, 서버 메모리에도 회원 키나 개별 방문을 반환하지 않는다.
    const totals = await this.query(this.prisma.$queryRaw<{ tag: string; votes: bigint }[]>`
      WITH latest AS (
        SELECT DISTINCT ON (v.reviewer_id) v.tags
        FROM verified_venue_visits v
        JOIN users u ON u.id = v.reviewer_id
        JOIN user_auths a ON a.user_id = u.id
        WHERE v.venue_id = ${venueId} AND v.use_for_recommendations
          AND v.visited_at <= CURRENT_TIMESTAMP AND u.status = 'active' AND a.identity_verified
        ORDER BY v.reviewer_id, v.visited_at DESC, v.appointment_id COLLATE "C" DESC
      )
      SELECT tag, COUNT(*) AS votes
      FROM latest CROSS JOIN LATERAL unnest(latest.tags) AS response(tag)
      GROUP BY tag
    `);
    const counts: Partial<Record<VenueFeedbackTag, number>> = {};
    for (const { tag, votes } of totals) {
      if (isVenueFeedbackTag(tag)) counts[tag] = Number(votes);
    }
    return venueSummaryFromCounts(venueId, counts);
  }
}
