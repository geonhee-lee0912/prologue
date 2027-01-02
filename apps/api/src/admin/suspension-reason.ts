import { HttpStatus } from '@nestjs/common';
import { ErrorCode, type SuspensionReason } from '@prologue/shared';
import { AppException } from '../common/exceptions/app.exception';

/** 사유 없이 정지하지 않는다 — 본인이 무엇을 설명해야 할지 알 수 있게 (운영자 결정 2026-12-27) */
export function requireSuspensionReason(reason: SuspensionReason | undefined): SuspensionReason {
  if (!reason) throw new AppException(ErrorCode.VALIDATION_ERROR, '정지 사유를 골라 주세요.', HttpStatus.BAD_REQUEST);
  return reason;
}
