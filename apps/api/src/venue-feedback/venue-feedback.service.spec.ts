import { BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { PrismaService } from '../prisma/prisma.service';
import { VenueFeedbackService } from './venue-feedback.service';

function setup() {
  const visit = { findFirst: vi.fn(), findMany: vi.fn(), updateMany: vi.fn() };
  const prisma = { verifiedVenueVisit: visit, $queryRaw: vi.fn() };
  return { service: new VenueFeedbackService(prisma as unknown as PrismaService), prisma, visit };
}
const entry = { tags: ['quiet'], useForRecommendations: true };

describe('인증된 방문의 장소 후기', () => {
  it('내 후기 자리 목록 — 본인의 검증된 과거 방문의 약속·장소·날짜만, 상대는 담지 않는다 (약속과 만남 리뷰 12-21)', async () => {
    const { service, visit } = setup();
    visit.findMany.mockResolvedValue([{ appointmentId: 'appointment', venueId: 'onion-seongsu', visitedAt: new Date('2026-12-20T10:00:00Z') }]);
    await expect(service.visits('self')).resolves.toEqual({ visits: [{ appointmentId: 'appointment', venueId: 'onion-seongsu', visitedAt: '2026-12-20T10:00:00.000Z' }] });
    expect(visit.findMany).toHaveBeenCalledWith({
      where: { reviewerId: 'self', visitedAt: { lte: expect.any(Date) }, reviewer: { status: 'active', auth: { identityVerified: true } } },
      select: { appointmentId: true, venueId: true, visitedAt: true }, orderBy: { visitedAt: 'desc' }, take: 50,
    });
  });

  it('본인의 검증된 과거 방문 행만 읽고, 다른 사람 또는 확인 전 약속은 동일하게 숨긴다', async () => {
    const { service, visit } = setup();
    const where = {
      appointmentId: 'appointment', reviewerId: 'self', visitedAt: { lte: expect.any(Date) },
      reviewer: { status: 'active', auth: { identityVerified: true } },
    };
    visit.findFirst.mockResolvedValueOnce(null).mockResolvedValueOnce({ tags: [], useForRecommendations: false }).mockResolvedValueOnce(entry);
    await expect(service.own('self', 'appointment')).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.own('self', 'appointment')).resolves.toBeNull();
    await expect(service.own('self', 'appointment')).resolves.toEqual(entry);
    expect(visit.findFirst).toHaveBeenCalledWith({ where, select: { tags: true, useForRecommendations: true, note: true } });
  });

  it('검증 행을 생성하지 않고 기존 행에서만 작성·수정해 재시도와 동시 쓰기에도 한 건이다', async () => {
    const { service, visit } = setup();
    visit.updateMany.mockResolvedValueOnce({ count: 0 }).mockResolvedValueOnce({ count: 1 });
    await expect(service.save('self', 'appointment', entry)).rejects.toBeInstanceOf(NotFoundException);
    const edit = { tags: ['lively'], useForRecommendations: false };
    await expect(service.save('self', 'appointment', edit)).resolves.toEqual(edit);
    expect(visit.updateMany).toHaveBeenLastCalledWith({
      where: { appointmentId: 'appointment', reviewerId: 'self', visitedAt: { lte: expect.any(Date) },
        reviewer: { status: 'active', auth: { identityVerified: true } } },
      data: edit,
    });
  });

  it('요청 본문의 참석 여부·장소·상대 평가는 받지 않는다', async () => {
    const { service, visit } = setup();
    for (const extra of [{ attendance: 'met' }, { venueId: 'different' }, { review: 'partner feedback' }]) {
      await expect(service.save('self', 'appointment', { ...entry, ...extra })).rejects.toBeInstanceOf(BadRequestException);
    }
    expect(visit.updateMany).not.toHaveBeenCalled();
  });

  it('후기 글만 보내도 작성자 행에 마스킹해서 저장하고 내 후기에서 읽는다', async () => {
    const { service, visit } = setup();
    const privateFeedback = { tags: [], useForRecommendations: false, note: '창가 · mail@example.test' };
    const masked = { ...privateFeedback, note: '창가 · [이메일]' };
    visit.updateMany.mockResolvedValue({ count: 1 });
    visit.findFirst.mockResolvedValue(masked);
    await expect(service.save('self', 'appointment', privateFeedback)).resolves.toEqual(masked);
    expect(visit.updateMany).toHaveBeenCalledWith({
      where: expect.objectContaining({ reviewerId: 'self', appointmentId: 'appointment' }),
      data: masked,
    });
    await expect(service.own('self', 'appointment')).resolves.toEqual(masked);
  });

  it('구버전의 태그 변경은 글을 보존하고, 글을 비우면 태그를 남겨둔다', async () => {
    const { service, visit } = setup();
    visit.updateMany.mockResolvedValue({ count: 1 });
    await service.save('self', 'appointment', entry);
    expect(visit.updateMany.mock.calls[0][0].data).not.toHaveProperty('note');
    await service.save('self', 'appointment', { ...entry, note: '' });
    expect(visit.updateMany.mock.calls[1][0].data).toEqual({ ...entry, note: null });
    visit.findFirst.mockResolvedValue({ ...entry, note: null });
    await expect(service.own('self', 'appointment')).resolves.toEqual(entry);
  });

  it('삭제는 작성자의 태그, 글과 추천 동의를 함께 지우고 다른 약속의 존재 여부를 드러내지 않는다', async () => {
    const { service, visit } = setup();
    visit.updateMany.mockResolvedValue({ count: 0 });
    await expect(service.remove('self', 'appointment')).resolves.toBeNull();
    expect(visit.updateMany).toHaveBeenCalledWith({
      where: { reviewerId: 'self', appointmentId: 'appointment' }, data: { tags: [], useForRecommendations: false, note: null },
    });
  });

  it('집계에서 개별 응답·빈도·소수 의견을 공개하지 않는다', async () => {
    const { service, prisma } = setup();
    prisma.$queryRaw.mockResolvedValue([{ tag: 'quiet', votes: 3n }, { tag: 'roomy', votes: 2n }]);
    await expect(service.summary('venue')).resolves.toEqual({ venueId: 'venue', tags: ['quiet'] });
    expect(prisma.$queryRaw.mock.calls[0][0].join(' ')).not.toContain('private_note');
  });

  it('DB 장애는 방문 정보가 없는 서비스 일시 중단 응답으로 처리한다', async () => {
    const { service, visit } = setup();
    visit.findFirst.mockRejectedValue(new Error('private database arguments'));
    await expect(service.own('self', 'appointment')).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(service.own('self', 'appointment')).rejects.not.toThrow('private database arguments');
  });
});
