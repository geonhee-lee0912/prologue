import { HttpStatus, Injectable, Logger } from '@nestjs/common';
import { type AttendanceKey, ErrorCode, GALPI_COPY, type GalpiTurnResultDto, MEETING_COPY, POLICY, type QuickReplySpec, quickReplyOptions } from '@prologue/shared';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { writeGalpiFact } from '../profile/fact-rules';
import { GalpiAccessService } from './access.service';
import { ConversationService } from './conversation.service';
import { KnownService } from './known.service';
import { advanceLastUserMessageAt, type GalpiLine, loadRenderContext, orderedAt, readQuickReply, saveGalpiLine, toMessageDto } from './messages';

type AnswerTx = Pick<PrismaService, 'galpiState' | 'profileFact' | 'user' | 'appointment' | 'appointmentSide' | 'verifiedVenueVisit'>;

const DAY_MS = 86_400_000;

/**
 * 갈피가 건넨 버튼에 답하기 — 조건 허락, 실용 정보, 말 놓기 (AI 엔진 문서 5.2·5.3), 선택지·구독 이야기 (에이전트 설계 8·12장)
 * LLM 을 부르지 않는다. 버튼 하나에는 한 번만 답한다 (리뷰 2)
 */
@Injectable()
export class QuickReplyService {
  private readonly logger = new Logger(QuickReplyService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly access: GalpiAccessService,
    private readonly known: KnownService,
    private readonly conversation: ConversationService,
  ) {}

  /** 결과의 messages 는 [내 답, 갈피 답] */
  async answer(userId: string, messageId: string, key: string, now = new Date()): Promise<GalpiTurnResultDto> {
    await this.access.assertCanTalk(userId);
    const question = await this.prisma.galpiMessage.findFirst({ where: { id: messageId, userId, sender: 'galpi' } });
    const spec = question ? readQuickReply(question.quickReply) : null;
    const option = spec ? quickReplyOptions(spec).find((o) => o.key === key) : undefined;
    if (!spec || !option) {
      throw new AppException(ErrorCode.QUICK_REPLY_INVALID, '이 버튼에는 답할 수 없어요.', HttpStatus.BAD_REQUEST);
    }
    // 참석 답은 이틀째가 끝날 때까지만 (약속과 만남 설계 5장) — 지난 답은 차지하지 않고 기록하지 않는다
    if (spec.until && now > new Date(spec.until)) {
      throw new AppException(ErrorCode.QUICK_REPLY_INVALID, '답할 수 있는 때가 지났어요.', HttpStatus.BAD_REQUEST);
    }
    if (spec.type === 'choice') return this.answerChoice(userId, messageId, key, option.label, now);
    if (spec.type === 'membership_pitch') return this.answerPitch(userId, messageId, key, now);
    if (spec.type === 'pass_help') return this.answerPassHelp(userId, messageId, key);

    const saved = await this.prisma.$transaction(async (tx) => {
      // 먼저 차지한 요청만 답한다 — 더블 탭·재시도·동시 요청
      const claimed = await tx.galpiMessage.updateMany({
        where: { id: messageId, userId, answeredKey: null },
        data: { answeredKey: key },
      });
      if (claimed.count === 0) {
        throw new AppException(ErrorCode.QUICK_REPLY_INVALID, '이미 답한 질문이에요.', HttpStatus.CONFLICT);
      }
      const ack = await applyAnswer(tx, userId, spec, key, now);
      // 버튼 답은 턴으로 세지 않는다(성의 검증은 직접 한 말로, 스펙 5.4). 돌아온 것으로는 본다 (스펙 7장)
      // 상태 행을 먼저 잠그고, 요청이 늦게 처리됐으면 이미 저장된 말 뒤에 놓는다 (PR 14 Codex 7차)
      await tx.galpiState.update({ where: { userId }, data: { unansweredProactive: 0 } });
      const at = await orderedAt(tx, userId, now);
      const echo = await tx.galpiMessage.create({
        data: { userId, sender: 'user', kind: 'text', content: option.label, createdAt: at },
      });
      await advanceLastUserMessageAt(tx, userId, at);
      // 버튼 답에는 바로 답했다 — 기다리는 답이 없으면 다음 묶음에 넣지 않는다(있으면 그 묶음과 함께 간다)
      await tx.galpiState.updateMany({ where: { userId, replyDueAt: null }, data: { answeredThrough: at } });
      const reply = await saveGalpiLine(tx, userId, typeof ack === 'string' ? { content: ack } : ack, new Date(at.getTime() + 1));
      return [echo, reply];
    });

    if (spec.type === 'practical') {
      // 실용 정보가 모이면 알게 됨이 될 수 있다. 첫 리포트는 오래 걸려 기다리지 않는다 — 대화방에 나중에 도착한다
      void this.known.checkAndMarkKnown(userId, now).catch(() => this.logger.warn(`known check failed user=${userId}`));
    }
    const ctx = await loadRenderContext(this.prisma, userId);
    return { messages: saved.map((m) => toMessageDto(m, ctx)) };
  }

  /** 먼저 차지한 요청만 답한다 — 더블 탭·재시도·동시 요청 */
  private async claim(userId: string, messageId: string, key: string): Promise<void> {
    const claimed = await this.prisma.galpiMessage.updateMany({ where: { id: messageId, userId, answeredKey: null }, data: { answeredKey: key } });
    if (claimed.count === 0) throw new AppException(ErrorCode.QUICK_REPLY_INVALID, '이미 답한 질문이에요.', HttpStatus.CONFLICT);
  }

  /**
   * 선택지 — 고른 답은 사용자 말로 저장하고 바로 답하게 예약한다. "직접 말할래요"는 차지만 하고 앱이 입력창을 연다.
   * 받지 못하면(오늘 횟수가 다 참 등) 차지를 되돌려 다시 고를 수 있게 한다
   */
  private async answerChoice(userId: string, messageId: string, key: string, label: string, now: Date): Promise<GalpiTurnResultDto> {
    if (key === 'own') {
      await this.claim(userId, messageId, key);
      return { messages: [] };
    }
    // 차지와 말 저장은 한 트랜잭션 — 저장 전에 실패하면 차지도 되돌아가고, 저장된 뒤 화면용 조회가 실패해도 차지는 남는다
    const saved = await this.conversation.acceptChoice(userId, label, now, { messageId, key });
    const ctx = await loadRenderContext(this.prisma, userId);
    return { messages: [toMessageDto(saved, ctx)], status: await this.conversation.status(userId, now) };
  }

  /** 같이 다듬기 — 고른 것만 남긴다. 그다음은 앱의 카드가 보여 준다 (무시·노쇼·기다림 설계 6.4) */
  private async answerPassHelp(userId: string, messageId: string, key: string): Promise<GalpiTurnResultDto> {
    const claimed = await this.prisma.galpiMessage.updateMany({ where: { id: messageId, userId, answeredKey: null }, data: { answeredKey: key } });
    if (claimed.count === 0) throw new AppException(ErrorCode.QUICK_REPLY_INVALID, '이미 답한 질문이에요.', HttpStatus.CONFLICT);
    return { messages: [] };
  }

  /** 구독 이야기 — 나중에(7일)·한동안 묻지 마(30일) 동안 다시 꺼내지 않는다. 화면은 앱의 구독 카드가 맡는다 (12장) */
  private async answerPitch(userId: string, messageId: string, key: string, now: Date): Promise<GalpiTurnResultDto> {
    const days = key === 'mute' ? POLICY.membership.pitchRestDays.mute : POLICY.membership.pitchRestDays.later;
    // 차지와 쉬는 기간은 한 트랜잭션 — 쉬는 기간 저장이 실패하면 차지도 되돌아가 다시 누를 수 있다 (PR 14 Codex 8차)
    await this.prisma.$transaction(async (tx) => {
      const claimed = await tx.galpiMessage.updateMany({ where: { id: messageId, userId, answeredKey: null }, data: { answeredKey: key } });
      if (claimed.count === 0) throw new AppException(ErrorCode.QUICK_REPLY_INVALID, '이미 답한 질문이에요.', HttpStatus.CONFLICT);
      await tx.galpiState.update({ where: { userId }, data: { pitchRestUntil: new Date(now.getTime() + days * DAY_MS) } });
    });
    return { messages: [] };
  }
}

/** 답을 반영하고 갈피의 고정 대사를 고른다 */
async function applyAnswer(tx: AnswerTx, userId: string, spec: QuickReplySpec, key: string, now: Date): Promise<string | GalpiLine> {
  if (spec.type === 'meeting_attendance' && spec.appointmentId) {
    // 내 참석 답만 남긴다 — 상대에게는 가지 않는다(하드룰 6). 대화가 끝난 뒤에도 받는다
    const attendance = key as AttendanceKey;
    await tx.appointmentSide.updateMany({ where: { appointmentId: spec.appointmentId, userId, attendance: null }, data: { attendance, answeredAt: now } });
    const appointment = await tx.appointment.findUnique({ where: { id: spec.appointmentId } });
    // 예시 장소에서 만났으면 장소 후기를 남길 자리가 생긴다 — 직접 적은 장소는 후기를 받지 않는다
    if (attendance === 'met' && appointment?.venueId) {
      await tx.verifiedVenueVisit.create({ data: { reviewerId: userId, appointmentId: appointment.id, venueId: appointment.venueId, visitedAt: appointment.when } });
    }
    // 이어서 들려주는 만남 이야기는 갈피가 연 대화다 — 늦게 답해도 답한 때부터 다시 연다(하루 턴으로 세지 않는다, 설계 4-11·11장)
    await tx.galpiState.updateMany({ where: { userId }, data: { threadOpener: 'galpi', threadAt: now } });
    return MEETING_COPY.ack[attendance];
  }
  if (spec.type === 'meeting_area') {
    // 지역은 앱이 소개 기준으로 먼저 저장한다 — 비어 있으면 거절하고(차지도 되돌아간다) 앱이 다시 저장하게 한다
    const user = await tx.user.findUnique({ where: { id: userId }, select: { meetingAreas: true } });
    if (!user?.meetingAreas.length) {
      throw new AppException(ErrorCode.QUICK_REPLY_INVALID, '만날 지역을 먼저 골라 주세요.', HttpStatus.BAD_REQUEST);
    }
    return { content: GALPI_COPY.introReadyGathering, quickReply: { type: 'intro_ready' } };
  }
  if (spec.type === 'speech_level') {
    if (key === 'casual') await tx.galpiState.update({ where: { userId }, data: { speechLevel: 'casual' } });
    return key === 'casual' ? GALPI_COPY.speechAck.casual : GALPI_COPY.speechAck.keep;
  }
  if (!spec.fact) throw new AppException(ErrorCode.QUICK_REPLY_INVALID, '이 버튼에는 답할 수 없어요.', HttpStatus.BAD_REQUEST);
  const where = { userId_key: { userId, key: spec.fact } };
  if (spec.type === 'condition_permission') {
    const letterAllowed = key === 'allow';
    await tx.profileFact.upsert({ where, create: { userId, key: spec.fact, letterAllowed }, update: { letterAllowed } });
    return letterAllowed ? GALPI_COPY.conditionAck.allow : GALPI_COPY.conditionAck.deny;
  }
  // 직접 적은 칸은 덮지 않는다 (가입 연결 설계 5.2 규칙 2)
  await writeGalpiFact(tx, userId, spec.fact, key, now);
  return GALPI_COPY.practicalAck;
}
