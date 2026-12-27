import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import type { Inquiry, Prisma } from '@prisma/client';
import { ErrorCode } from '@prologue/shared';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import type { CurrentAdminData } from '../auth/admin-payload.types';
import type { AnswerInquiryDto } from './dto/answer-inquiry.dto';

export type InquiryFilter = 'waiting' | 'answered' | 'all';

export interface AdminInquiryItem {
  id: string;
  kind: string;
  createdAt: Date;
  answeredAt: Date | null;
}

export interface AdminInquiryDetail extends AdminInquiryItem {
  body: string;
  email: string;
  memo: string | null;
  user: { id: string; status: string; suspensionReason: string | null };
}

const WHERE: Record<InquiryFilter, Prisma.InquiryWhereInput> = {
  waiting: { answeredAt: null },
  answered: { answeredAt: { not: null } },
  all: {},
};

const toItem = (i: Inquiry): AdminInquiryItem => ({ id: i.id, kind: i.kind, createdAt: i.createdAt, answeredAt: i.answeredAt });

/** 문의 읽기 — 답은 운영자가 이메일로 직접 보내고, 여기에는 답했다는 표시만 남긴다 */
@Injectable()
export class AdminInquiriesService {
  private readonly logger = new Logger(AdminInquiriesService.name);

  constructor(private readonly prisma: PrismaService) {}

  async list(filter: { status?: InquiryFilter; page?: number; pageSize?: number }): Promise<{ items: AdminInquiryItem[]; total: number }> {
    const status = filter.status && Object.hasOwn(WHERE, filter.status) ? filter.status : 'waiting';
    const page = Math.max(1, filter.page || 1);
    const pageSize = Math.min(100, Math.max(1, filter.pageSize || 20));
    const where = WHERE[status];
    const [rows, total] = await Promise.all([
      this.prisma.inquiry.findMany({ where, orderBy: { createdAt: status === 'waiting' ? 'asc' : 'desc' }, skip: (page - 1) * pageSize, take: pageSize }),
      this.prisma.inquiry.count({ where }),
    ]);
    return { items: rows.map(toItem), total };
  }

  async detail(id: string): Promise<AdminInquiryDetail> {
    const inquiry = await this.prisma.inquiry.findUnique({ where: { id } });
    const user = inquiry && await this.prisma.user.findUnique({ where: { id: inquiry.userId }, select: { id: true, status: true, suspensionReason: true } });
    if (!inquiry || !user) throw new AppException(ErrorCode.NOT_FOUND, '문의를 찾을 수 없습니다.', HttpStatus.NOT_FOUND);
    return {
      ...toItem(inquiry),
      body: inquiry.body,
      email: inquiry.email,
      memo: inquiry.memo,
      user: { id: user.id, status: user.status, suspensionReason: user.suspensionReason },
    };
  }

  async answer(id: string, dto: AnswerInquiryDto, admin: CurrentAdminData, meta: { ip?: string; userAgent?: string } = {}, now = new Date()): Promise<AdminInquiryDetail> {
    const memo = dto.memo?.trim() || null;
    await this.prisma.$transaction(async (tx) => {
      // 두 운영자가 동시에 눌러도 먼저 온 표시 하나만
      const { count } = await tx.inquiry.updateMany({ where: { id, answeredAt: null }, data: { answeredAt: now, answeredBy: admin.adminId, memo } });
      if (count === 0) throw new AppException(ErrorCode.VALIDATION_ERROR, '이미 답했거나 없는 문의예요.', HttpStatus.CONFLICT);
      await tx.adminAuditLog.create({
        data: {
          adminId: admin.adminId,
          action: 'answer_inquiry',
          targetType: 'inquiry',
          targetId: id,
          metadata: { hasMemo: memo !== null },
          ipAddress: meta.ip,
          userAgent: meta.userAgent,
        },
      });
    });
    this.logger.log(`inquiry ${id} answered by admin ${admin.adminId}`);
    return this.detail(id);
  }
}
