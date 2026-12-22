import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { NoShowCase, Prisma } from '@prisma/client';
import { ErrorCode } from '@prologue/shared';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import type { CurrentAdminData } from '../auth/admin-payload.types';
import type { DecideNoShowDto } from './dto/decide-no-show.dto';

export type NoShowAppealFilter = 'waiting' | 'decided' | 'all';

export interface NoShowAppealItem {
  id: string;
  noticedAt: Date;
  appealAt: Date | null;
  decision: string | null;
  decidedAt: Date | null;
}

export interface NoShowAppealDetail extends NoShowAppealItem {
  userId: string;
  /** 결정하고 180일이 지나면 지워져 null */
  appealText: string | null;
  memo: string | null;
  appointments: { when: Date; myAttendance: string | null; triedToChange: boolean }[];
  past: { noticedAt: Date; appealed: boolean; decision: string | null }[];
}

const WHERE: Record<NoShowAppealFilter, Prisma.NoShowCaseWhereInput> = {
  waiting: { appealAt: { not: null }, decision: null },
  decided: { appealAt: { not: null }, decision: { not: null } },
  all: { appealAt: { not: null } },
};

const toItem = (c: NoShowCase): NoShowAppealItem => ({ id: c.id, noticedAt: c.noticedAt, appealAt: c.appealAt, decision: c.decision, decidedAt: c.decidedAt });

/**
 * 만남 소명 — 본인이 사정을 보냈을 때만 사람이 읽는다 (무시·노쇼·기다림 설계 5.2, 하드룰 7).
 * 누가 알렸는지와 두 사람의 대화는 운영자에게도 보이지 않는다
 */
@Injectable()
export class AdminNoShowService {
  private readonly logger = new Logger(AdminNoShowService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list(filter: { status?: NoShowAppealFilter; page?: number; pageSize?: number }): Promise<{ items: NoShowAppealItem[]; total: number }> {
    const status = filter.status && WHERE[filter.status] ? filter.status : 'waiting';
    const page = Math.max(1, filter.page || 1);
    const pageSize = Math.min(100, Math.max(1, filter.pageSize || 20));
    const where = WHERE[status];
    const [rows, total] = await Promise.all([
      this.prisma.noShowCase.findMany({ where, orderBy: { appealAt: status === 'waiting' ? 'asc' : 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.noShowCase.count({ where }),
    ]);
    return { items: rows.map(toItem), total };
  }

  async detail(id: string): Promise<NoShowAppealDetail> {
    const c = await this.prisma.noShowCase.findUnique({ where: { id } });
    if (!c) throw new AppException(ErrorCode.NOT_FOUND, '안내를 찾을 수 없습니다.', HttpStatus.NOT_FOUND);
    const [appointments, sides, changes, others] = await Promise.all([
      this.prisma.appointment.findMany({ where: { id: { in: c.appointmentIds } }, orderBy: { when: 'asc' } }),
      this.prisma.appointmentSide.findMany({ where: { appointmentId: { in: c.appointmentIds }, userId: c.userId } }),
      this.prisma.appointment.findMany({ where: { revisionOfId: { in: c.appointmentIds }, proposerId: c.userId } }),
      this.prisma.noShowCase.findMany({ where: { userId: c.userId, id: { not: c.id } }, orderBy: { noticedAt: 'desc' } }),
    ]);
    return {
      ...toItem(c),
      userId: c.userId,
      appealText: c.appealText,
      memo: c.memo,
      appointments: appointments.map((a) => ({
        when: a.when,
        myAttendance: sides.find((s) => s.appointmentId === a.id)?.attendance ?? null,
        // 본인이 바꾸자고 해서 확정된 약속도 바꾸려 한 것이다
        triedToChange: (a.revisionOfId !== null && a.proposerId === c.userId) || changes.some((x) => x.revisionOfId === a.id),
      })),
      past: others.map((o) => ({ noticedAt: o.noticedAt, appealed: o.appealAt !== null, decision: o.decision })),
    };
  }

  async decide(id: string, dto: DecideNoShowDto, admin: CurrentAdminData, meta: { ip?: string; userAgent?: string } = {}, now = new Date()): Promise<NoShowAppealDetail> {
    const memo = dto.memo?.trim() || null;
    await this.prisma.$transaction(async (tx) => {
      // 두 운영자가 동시에 눌러도 먼저 온 결정 하나만
      const { count } = await tx.noShowCase.updateMany({
        where: { id, appealAt: { not: null }, decision: null },
        data: { decision: dto.decision === 'accept' ? 'accepted' : 'rejected', decidedAt: now, decidedBy: admin.adminId, memo },
      });
      if (count === 0) throw new AppException(ErrorCode.VALIDATION_ERROR, '이미 결정했거나 읽을 사정이 없는 안내예요.', HttpStatus.CONFLICT);
      await tx.adminAuditLog.create({
        data: {
          adminId: admin.adminId,
          action: `${dto.decision}_no_show_appeal`,
          targetType: 'no_show_case',
          targetId: id,
          metadata: { hasMemo: memo !== null },
          ipAddress: meta.ip,
          userAgent: meta.userAgent,
        },
      });
    });
    this.logger.log(`no-show appeal ${id} decided (${dto.decision}) by admin ${admin.adminId}`);
    return this.detail(id);
  }
}
