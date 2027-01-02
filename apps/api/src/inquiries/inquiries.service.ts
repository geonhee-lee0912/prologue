import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { ErrorCode, type InquiryInput, type InquiryKind, isEmailAddress, POLICY, scrubForStorage } from '@prologue/shared';
import { JwtIssuerService } from '../auth/jwt-issuer.service';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';

const DAY_MS = 24 * 60 * 60 * 1000;

/** 문의 받기 (운영자 결정 2026-12-27) — 운영 도구에 모으고, 답은 적어 준 이메일로 사람이 보낸다 */
@Injectable()
export class InquiriesService {
  private readonly logger = new Logger(InquiriesService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtIssuer: JwtIssuerService,
  ) {}

  /** 로그인하지 못한 사람 — 정지됐거나, 가입한 계정을 쓸 수 없는 사람 */
  async createWithPass({ pass, ...input }: InquiryInput & { pass: string }): Promise<void> {
    const holder = this.jwtIssuer.readInquiryPass(pass);
    if (!holder) throw new AppException(ErrorCode.UNAUTHORIZED, '시간이 지났어요. 다시 로그인한 뒤 보내 주세요.', HttpStatus.UNAUTHORIZED);
    await this.create(holder.userId, holder.kind, input);
  }

  async create(userId: string, kind: InquiryKind, input: InquiryInput, now = new Date()): Promise<void> {
    const body = input.body.trim();
    const email = input.email.trim();
    if (!body || !isEmailAddress(email)) {
      throw new AppException(ErrorCode.VALIDATION_ERROR, '문의 내용과 이메일을 확인해 주세요.', HttpStatus.BAD_REQUEST);
    }
    const today = await this.prisma.inquiry.count({ where: { userId, createdAt: { gt: new Date(now.getTime() - DAY_MS) } } });
    if (today >= POLICY.inquiry.maxPerDay) {
      throw new AppException(ErrorCode.DAILY_LIMIT_REACHED, '오늘은 더 보낼 수 없어요. 내일 다시 보내 주세요.', HttpStatus.TOO_MANY_REQUESTS);
    }
    await this.prisma.inquiry.create({ data: { userId, kind, body: scrubForStorage(body).text, email, createdAt: now } });
    this.logger.log(`inquiry received kind=${kind} user=${userId}`);
  }
}
