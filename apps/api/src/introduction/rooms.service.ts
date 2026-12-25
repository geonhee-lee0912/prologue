import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Appointment, Introduction, IntroductionSide, PersonMessage, Prisma } from '@prisma/client';
import {
  type AppointmentDto,
  type AppointmentResultDto,
  type AppointmentState,
  type AppointmentStatusDto,
  ATTENDANCE_KEYS,
  type AttendanceKey,
  declineMeetingText,
  type DeclineAppointmentInput,
  ErrorCode,
  MEETING_COPY,
  MEETING_PLACES,
  meetingAcceptanceText,
  planAccept,
  planCancel,
  planDecline,
  planPropose,
  proposalSummary,
  type ProposeAppointmentInput,
  PERSON_CHAT_COPY,
  POLICY,
  politeEndNoteFrom,
  PUSH_PROVIDER,
  type PersonMessageDto,
  type PushProvider,
  redactContacts,
  type RoomDto,
  type RoomEndKindDto,
  type RoomMessagesDto,
  type RoomReportInput,
  type RoomsDto,
  type SendPersonMessageInput,
} from '@prologue/shared';
import { AppException } from '../common/exceptions/app.exception';
import { GalpiAccessService } from '../galpi/access.service';
import { GalpiNotifier } from '../galpi/notifier';
import { PrismaService } from '../prisma/prisma.service';
import { currentUserId } from '../users/rejoin';
import type { ReportTypeEnum } from '../safety/dto/create-report.dto';
import { cancelFutureAppointments } from './appointment-cancel';
import { appendGalpiLine } from './introduction.service';
import { signLetterPhoto } from './letter-photo-token';
import { cutOff } from './letters.service';
import { lapsedOutcome, outcomeOnEnd, outcomeOnSend, restoredConnectedAt } from './room-rules';

type Tx = Prisma.TransactionClient;
type Db = Pick<Tx, 'introduction' | 'introductionSide' | 'user' | 'block' | 'appointment' | 'appointmentSide'>;

const DAY_MS = 86_400_000;
const PHOTO_TOKEN_TTL_MS = 60 * 60 * 1000;
const CLIENT_ID = /^[A-Za-z0-9_-]{1,64}$/;

const notFound = () => new AppException(ErrorCode.LETTER_NOT_FOUND, '대화방을 찾을 수 없어요.', HttpStatus.NOT_FOUND);
const closed = () => new AppException(ErrorCode.LETTER_CLOSED, '이미 끝난 대화예요.', HttpStatus.CONFLICT);
const invalid = (message: string) => new AppException(ErrorCode.VALIDATION_ERROR, message, HttpStatus.BAD_REQUEST);
const changed = () => new AppException(ErrorCode.APPOINTMENT_CHANGED, '이미 바뀐 약속이에요.', HttpStatus.CONFLICT);

/**
 * 사람 대화방 — 보내기·받기·정중히 끝내기·끝났어요 알리기·나가기·신고 (사람과의 대화 설계 4·7장).
 * 대화방 번호는 편지 번호. 응답에는 상대 내부 ID·읽음·접속·결과 이름이 없다. 메시지는 AI 에 보내지 않고 로그에 남기지 않는다
 */
@Injectable()
export class RoomsService {
  private readonly logger = new Logger(RoomsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: GalpiNotifier,
    @Inject(PUSH_PROVIDER) private readonly push: PushProvider,
    private readonly access: GalpiAccessService,
    private readonly config: ConfigService,
  ) {}

  /** 연결된 편지 중 내가 나가지 않았고 차단·탈퇴·정지로 끊기지 않은 것 — 최근 대화 순 */
  async list(userId: string, now = new Date()): Promise<RoomsDto> {
    await this.access.assertVerified(userId);
    const mine = await this.prisma.introductionSide.findMany({ where: { userId, leftAt: null } });
    const intros = await this.prisma.introduction.findMany({ where: { id: { in: mine.map((s) => s.introductionId) }, status: 'connected' } });
    const rooms: RoomDto[] = [];
    for (const intro of intros) {
      if (await cutOff(this.prisma, intro)) continue;
      rooms.push(await this.toDto(intro, userId, now));
    }
    const lastAt = (room: RoomDto) => room.lastMessage?.at ?? room.connectedAt;
    return { rooms: rooms.sort((a, b) => lastAt(b).localeCompare(lastAt(a))) };
  }

  /** after 가 있으면 그 메시지 뒤의 것만 (몇 초마다 받기). 모르는 번호면 전부 */
  async messages(userId: string, id: string, after: string | undefined): Promise<RoomMessagesDto> {
    await this.access.assertVerified(userId);
    const { intro } = await this.loadRoom(this.prisma, userId, id);
    const anchor = after ? await this.prisma.personMessage.findFirst({ where: { id: after, introductionId: id } }) : null;
    const rows = await this.prisma.personMessage.findMany({
      where: { introductionId: id, ...(anchor ? { createdAt: { gt: anchor.createdAt } } : {}) },
      orderBy: { createdAt: 'asc' },
    });
    const ended = intro.endedAt ? { at: intro.endedAt.toISOString(), kind: endKind(intro, userId) } : null;
    return { messages: rows.map((m) => toMessageDto(m, userId)), ended, appointments: await appointmentDtos(this.prisma, id, userId) };
  }

  async send(userId: string, id: string, input: SendPersonMessageInput, now = new Date()): Promise<PersonMessageDto> {
    await this.access.assertVerified(userId);
    const text = (input.text ?? '').trim();
    if (!text || [...text].length > POLICY.conversation.messageMaxChars) throw invalid(`메시지는 1~${POLICY.conversation.messageMaxChars}자로 보내 주세요.`);
    if (!CLIENT_ID.test(input.clientId ?? '')) throw invalid('보낼 번호가 올바르지 않아요.');
    const result = await this.prisma.$transaction(async (tx) => {
      const { intro, theirs } = await this.lockRoom(tx, userId, id);
      const existing = await tx.personMessage.findFirst({ where: { senderId: userId, clientId: input.clientId } });
      if (existing) {
        if (existing.introductionId !== id) throw invalid('보낼 번호가 올바르지 않아요.');
        return { saved: existing, partner: null };
      }
      if (intro.endedAt) throw closed();
      const createdAt = await nextAt(tx, id, now);
      const saved = await tx.personMessage.create({ data: { introductionId: id, senderId: userId, body: redactContacts(text), clientId: input.clientId, createdAt } });
      const judged = outcomeOnSend(intro, userId, createdAt);
      const data: Prisma.IntroductionUpdateInput = {
        ...(judged.firstMessage ? { firstMessageAt: createdAt, firstMessageBy: userId } : {}),
        ...(judged.outcome ? { outcome: judged.outcome, outcomeAt: judged.outcomeAt } : {}),
      };
      if (Object.keys(data).length > 0) await tx.introduction.update({ where: { id }, data });
      return { saved, partner: theirs.userId };
    });
    if (result.partner) await this.pushMessage(result.partner, id);
    return toMessageDto(result.saved, userId);
  }

  /**
   * 약속 보내기 — 새 제안·내 제안 고치기(editOf)·받은 제안이나 확정 약속에 다른 날 제안하기(replyTo).
   * 카드는 대화에 한 장으로 놓이고 대화 성립 판정에는 들어가지 않는다 (약속과 만남 설계 6장)
   */
  async propose(userId: string, id: string, input: ProposeAppointmentInput, now = new Date()): Promise<AppointmentResultDto> {
    await this.access.assertVerified(userId);
    if (!CLIENT_ID.test(input.clientId ?? '')) throw invalid('보낼 번호가 올바르지 않아요.');
    const place = redactContacts((input.place ?? '').trim());
    const typedAddress = input.address?.trim() ? redactContacts(input.address.trim()) : undefined;
    const when = new Date(input.when);
    if (!place || [...place].length > POLICY.meeting.placeMaxChars) throw invalid(`장소는 1~${POLICY.meeting.placeMaxChars}자로 적어 주세요.`);
    if (typedAddress && [...typedAddress].length > POLICY.meeting.addressMaxChars) throw invalid(`주소는 ${POLICY.meeting.addressMaxChars}자까지 적을 수 있어요.`);
    // 예시 장소 번호는 그 장소의 이름·주소와 함께일 때만 — 다른 곳에 번호를 붙이면 만난 뒤 장소 후기가 엉뚱한 곳에 쌓인다 (리뷰 12-21)
    const venue = input.venueId !== undefined ? MEETING_PLACES.find((p) => p.venueId === input.venueId) : undefined;
    if (input.venueId !== undefined && (!venue || place !== venue.place || (typedAddress !== undefined && typedAddress !== venue.address))) {
      throw invalid('장소를 다시 골라 주세요.');
    }
    const address = venue ? venue.address : typedAddress;
    if (Number.isNaN(when.getTime()) || when <= now) throw invalid('앞으로의 날짜와 시간을 골라 주세요.');
    const result = await this.prisma.$transaction(async (tx) => {
      const { intro, theirs } = await this.lockRoom(tx, userId, id);
      const existing = await tx.appointment.findUnique({ where: { proposerId_clientId: { proposerId: userId, clientId: input.clientId } } });
      if (existing) {
        if (existing.introductionId !== id) throw invalid('보낼 번호가 올바르지 않아요.');
        const card = await tx.personMessage.findFirst({ where: { appointmentId: existing.id, kind: 'proposal' } });
        return { messages: card ? [card] : [], partner: null };
      }
      if (await tx.personMessage.findFirst({ where: { senderId: userId, clientId: input.clientId } })) throw invalid('보낼 번호가 올바르지 않아요.');
      if (intro.endedAt) throw closed();
      const list = await tx.appointment.findMany({ where: { introductionId: id } });
      const plan = planPropose(list.map(toState), userId, { when, place, address, replyTo: input.replyTo, editOf: input.editOf }, now);
      if (!plan.ok) throw plan.reason === 'past' || plan.reason === 'blank' ? invalid('앞으로의 날짜와 장소를 골라 주세요.') : plan.reason === 'unchanged' ? invalid('바뀐 내용이 없어요.') : changed();
      const edited = input.editOf ? list.find((a) => a.id === input.editOf) : undefined;
      if (plan.replace.length) await tx.appointment.updateMany({ where: { id: { in: plan.replace } }, data: { status: 'replaced', decidedAt: now } });
      const appointment = await tx.appointment.create({
        data: {
          introductionId: id, proposerId: userId, clientId: input.clientId, when, place, address: address ?? null, venueId: input.venueId ?? null,
          replyToId: edited ? edited.replyToId : input.replyTo ?? null, revisionOfId: plan.revisionOf ?? null, createdAt: now,
        },
      });
      const card = await tx.personMessage.create({
        data: {
          introductionId: id, senderId: userId, clientId: input.clientId, kind: 'proposal', appointmentId: appointment.id,
          body: proposalSummary(!!plan.revisionOf, when.toISOString(), place), createdAt: await nextAt(tx, id, now),
        },
      });
      return { messages: [card], partner: theirs.userId };
    });
    return this.appointmentResult(userId, id, result);
  }

  /** 받은 제안 수락 — 확정 안내를 남기고 두 사람 몫의 참석 자리를 만든다. 변경 제안이면 원래 약속은 이전 제안이 된다 */
  async acceptAppointment(userId: string, id: string, appointmentId: string, now = new Date()): Promise<AppointmentResultDto> {
    await this.access.assertVerified(userId);
    const result = await this.prisma.$transaction(async (tx) => {
      const { intro, theirs } = await this.lockRoom(tx, userId, id);
      if (intro.endedAt) throw closed();
      const list = await tx.appointment.findMany({ where: { introductionId: id } });
      const plan = planAccept(list.map(toState), userId, appointmentId, now);
      if (!plan.ok) throw changed();
      const target = list.find((a) => a.id === appointmentId)!;
      const previous = target.revisionOfId ? list.find((a) => a.id === target.revisionOfId) : undefined;
      await tx.appointment.update({ where: { id: appointmentId }, data: { status: 'confirmed', decidedAt: now } });
      if (plan.replace.length) await tx.appointment.updateMany({ where: { id: { in: plan.replace } }, data: { status: 'replaced', decidedAt: now } });
      for (const side of [intro.userAId, intro.userBId]) await tx.appointmentSide.create({ data: { appointmentId, userId: side } });
      const notice = await tx.personMessage.create({
        data: {
          introductionId: id, senderId: userId, clientId: `accept-${appointmentId}`, kind: 'notice', appointmentId,
          body: meetingAcceptanceText(asPlace(target), previous && asPlace(previous)), createdAt: await nextAt(tx, id, now),
        },
      });
      return { messages: [notice], partner: theirs.userId };
    });
    return this.appointmentResult(userId, id, result);
  }

  /** 받은 제안에 "아직은" — 거절 문장은 보통 글로 남아 대화 성립에 들어간다(앱과 같다). 같은 보낼 번호면 처음 것 */
  async declineAppointment(userId: string, id: string, appointmentId: string, input: DeclineAppointmentInput, now = new Date()): Promise<AppointmentResultDto> {
    await this.access.assertVerified(userId);
    if (!CLIENT_ID.test(input.clientId ?? '')) throw invalid('보낼 번호가 올바르지 않아요.');
    const result = await this.prisma.$transaction(async (tx) => {
      const { intro, theirs } = await this.lockRoom(tx, userId, id);
      const existing = await tx.personMessage.findFirst({ where: { senderId: userId, clientId: input.clientId } });
      if (existing) {
        if (existing.introductionId !== id) throw invalid('보낼 번호가 올바르지 않아요.');
        return { messages: [existing], partner: null };
      }
      if (intro.endedAt) throw closed();
      const list = await tx.appointment.findMany({ where: { introductionId: id } });
      const plan = planDecline(list.map(toState), userId, appointmentId, now);
      if (!plan.ok) throw changed();
      await tx.appointment.update({ where: { id: appointmentId }, data: { status: 'declined', decidedAt: now } });
      const createdAt = await nextAt(tx, id, now);
      const saved = await tx.personMessage.create({ data: { introductionId: id, senderId: userId, body: declineMeetingText(plan.isRevision), clientId: input.clientId, createdAt } });
      const judged = outcomeOnSend(intro, userId, createdAt);
      const data: Prisma.IntroductionUpdateInput = {
        ...(judged.firstMessage ? { firstMessageAt: createdAt, firstMessageBy: userId } : {}),
        ...(judged.outcome ? { outcome: judged.outcome, outcomeAt: judged.outcomeAt } : {}),
      };
      if (Object.keys(data).length > 0) await tx.introduction.update({ where: { id }, data });
      return { messages: [saved], partner: theirs.userId };
    });
    return this.appointmentResult(userId, id, result);
  }

  /** 확정된 앞으로의 약속 취소 — 둘 중 누구나. 답 기다리는 그 변경 제안도 함께 */
  async cancelAppointment(userId: string, id: string, appointmentId: string, now = new Date()): Promise<AppointmentResultDto> {
    await this.access.assertVerified(userId);
    const result = await this.prisma.$transaction(async (tx) => {
      const { intro, theirs } = await this.lockRoom(tx, userId, id);
      if (intro.endedAt) throw closed();
      const list = await tx.appointment.findMany({ where: { introductionId: id } });
      const plan = planCancel(list.map(toState), appointmentId, now);
      if (!plan.ok) throw changed();
      await tx.appointment.updateMany({ where: { id: { in: plan.cancel } }, data: { status: 'cancelled', decidedAt: now } });
      const target = list.find((a) => a.id === appointmentId)!;
      const notice = await tx.personMessage.create({
        data: {
          introductionId: id, senderId: userId, clientId: `cancel-${appointmentId}`, kind: 'notice', appointmentId,
          body: MEETING_COPY.cancelledNote(target.place), createdAt: await nextAt(tx, id, now),
        },
      });
      return { messages: [notice], partner: theirs.userId };
    });
    return this.appointmentResult(userId, id, result);
  }

  private async appointmentResult(userId: string, id: string, result: { messages: PersonMessage[]; partner: string | null }): Promise<AppointmentResultDto> {
    if (result.partner) await this.pushMessage(result.partner, id);
    this.logger.log(`room appointment user=${userId} room=${id}`);
    return { messages: result.messages.map((m) => toMessageDto(m, userId)), appointments: await appointmentDtos(this.prisma, id, userId) };
  }

  /**
   * 정중히 끝내기 — 두 사람 모두에게 끝나고, 상대에게는 갈피가 전한다. 두 번 눌러도 한 번.
   * 이 대화를 신고한 사람이 끝내면 갈피의 말 없이 닫는다(앱 끝내기 화면과 같다) — 상대에게는 까닭 없이 끝남만
   */
  async end(userId: string, id: string, now = new Date()): Promise<RoomDto> {
    const line = await this.prisma.$transaction(async (tx) => {
      const { intro, theirs } = await this.lockRoom(tx, userId, id);
      if (intro.endedAt) return null;
      const reported = (await tx.report.findFirst({ where: { reporterId: userId, introductionId: id } })) !== null;
      const lapsed = lapsedOutcome(intro, now);
      const outcome = lapsed ? { outcome: lapsed.outcome, outcomeAt: lapsed.at } : settle(outcomeOnEnd(intro, reported), now);
      await tx.introduction.update({ where: { id }, data: { endedAt: now, endReason: reported ? 'review' : 'polite', endedBy: userId, ...outcome } });
      await cancelFutureAppointments(tx, id, now);
      if (reported) return null;
      const me = await tx.user.findUnique({ where: { id: userId }, select: { profile: { select: { displayName: true } } } });
      return appendGalpiLine(tx, theirs.userId, politeEndNoteFrom(me?.profile?.displayName ?? ''), now);
    });
    // 갈피의 말에는 끝낸 사람의 이름이 있다 — 알림에는 이름 없는 문장으로 (설계 4·9장)
    if (line) await this.notifier.notify(line.userId, line, 'room-ended', PERSON_CHAT_COPY.endPushBody);
    return this.reload(userId, id, now);
  }

  /** "끝났어요" — 성립 뒤 내 말에 정해진 날수만큼 답이 없을 때만. 사라진 쪽에는 알리지 않는다 */
  async faded(userId: string, id: string, now = new Date()): Promise<RoomDto> {
    await this.prisma.$transaction(async (tx) => {
      const { intro } = await this.lockRoom(tx, userId, id);
      if (intro.endedAt) throw closed();
      // 약속 안내("확정됐어요" 등)는 누구의 말도 아니다 — 글과 약속 카드만 센다 (앱 lastTurn 과 같다)
      const last = await tx.personMessage.findFirst({ where: { introductionId: id, kind: { not: 'notice' } }, orderBy: { createdAt: 'desc' } });
      const quietFor = last ? now.getTime() - last.createdAt.getTime() : 0;
      if (intro.outcome !== 'established' || !last || last.senderId !== userId || quietFor < POLICY.conduct.fadeNoticeDays * DAY_MS) {
        throw invalid('아직 알릴 수 있는 때가 아니에요.');
      }
      await tx.introduction.update({ where: { id }, data: { endedAt: now, endReason: 'faded', endedBy: userId } });
      await cancelFutureAppointments(tx, id, now);
    });
    return this.reload(userId, id, now);
  }

  /** 끝난 대화에서 나가기 — 내 목록에서만 사라진다 */
  async leave(userId: string, id: string, now = new Date()): Promise<void> {
    const { intro, mine } = await this.loadRoom(this.prisma, userId, id);
    if (!intro.endedAt) throw invalid('대화를 끝낸 뒤에 나갈 수 있어요.');
    await this.prisma.introductionSide.updateMany({ where: { id: mine.id, leftAt: null }, data: { leftAt: now } });
  }

  /** 신고 — 상대는 서버가 편지에서 찾는다. 차단·끝난 뒤에도 할 수 있다. 신고만으로 대화를 끝내지 않는다 */
  async report(userId: string, id: string, input: RoomReportInput, now = new Date()): Promise<void> {
    const intro = await this.prisma.introduction.findUnique({ where: { id } });
    // 이 기능 전에 연결된 대화방은 서로 수락한 시각이 없다 — 목록에 보이는 대화방이면 신고할 수 있다
    if (!intro || (intro.userAId !== userId && intro.userBId !== userId) || (intro.status !== 'connected' && !intro.connectedAt)) throw notFound();
    // 상대가 탈퇴하고 다시 가입했으면 지금 계정에 닿게 한다
    const targetUserId = await currentUserId(this.prisma, intro.userAId === userId ? intro.userBId : intro.userAId);
    await this.prisma.report.create({
      data: { reporterId: userId, targetUserId, reportType: input.reportType as ReportTypeEnum, description: input.description, introductionId: id, createdAt: now },
    });
    this.logger.log(`room report reporter=${userId} room=${id}`);
  }

  /** 상대에게 새 메시지 알림 — 이름·본문 없이. 실패해도 메시지는 남는다 */
  private async pushMessage(partnerId: string, roomId: string): Promise<void> {
    try {
      const token = await this.prisma.pushToken.findUnique({ where: { userId: partnerId } });
      if (!token) return;
      const result = await this.push.send({ to: token.token, title: PERSON_CHAT_COPY.pushTitle, body: PERSON_CHAT_COPY.pushBody, data: { screen: 'room', roomId } });
      if (result.status === 'error') this.logger.warn(`room push rejected user=${partnerId}`);
    } catch {
      this.logger.warn(`room push failed user=${partnerId}`);
    }
  }

  /** 대화방 행을 잠근다(같은 값으로 고쳐 겹친 요청이 차례로 돌게) — 보내기·끝내기·매시 판정이 결과를 한 번만 정한다 */
  private async lockRoom(tx: Tx, userId: string, id: string) {
    await this.loadRoom(tx, userId, id);
    await tx.introduction.updateMany({ where: { id, status: 'connected' }, data: { status: 'connected' } });
    return this.loadRoom(tx, userId, id);
  }

  /** 내가 있는 연결된 편지, 나가지 않았고 끊기지 않은 것 — 아니면 찾을 수 없음 */
  private async loadRoom(db: Db, userId: string, id: string): Promise<{ intro: Introduction; mine: IntroductionSide; theirs: IntroductionSide }> {
    const intro = await db.introduction.findUnique({ where: { id } });
    if (!intro || (intro.userAId !== userId && intro.userBId !== userId) || intro.status !== 'connected') throw notFound();
    const sides = await db.introductionSide.findMany({ where: { introductionId: id } });
    const mine = sides.find((s) => s.userId === userId);
    const theirs = sides.find((s) => s.userId !== userId);
    if (!mine || !theirs || mine.leftAt || (await cutOff(db, intro))) throw notFound();
    return { intro: { ...intro, connectedAt: restoredConnectedAt(intro, sides) }, mine, theirs };
  }

  private async reload(userId: string, id: string, now: Date): Promise<RoomDto> {
    const intro = await this.prisma.introduction.findUnique({ where: { id } });
    if (!intro) throw notFound();
    return this.toDto(intro, userId, now);
  }

  private async toDto(intro: Introduction, userId: string, now: Date): Promise<RoomDto> {
    const sides = await this.prisma.introductionSide.findMany({ where: { introductionId: intro.id } });
    const theirs = sides.find((s) => s.userId !== userId);
    const partnerId = theirs?.userId ?? '';
    const [partner, photo, last] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: partnerId }, select: { profile: { select: { displayName: true } } } }),
      this.prisma.photo.findFirst({ where: { userId: partnerId, deletedAt: null, reviewStatus: { not: 'rejected' } }, orderBy: { sortOrder: 'asc' } }),
      this.prisma.personMessage.findFirst({ where: { introductionId: intro.id }, orderBy: { createdAt: 'desc' } }),
    ]);
    // 서로 수락한 시각이 없던 편지(이 기능 전에 연결됨)는 두 사람의 마지막 답 시각으로
    const connectedAt = restoredConnectedAt(intro, sides);
    const ended = intro.endedAt ? { at: intro.endedAt.toISOString(), kind: endKind(intro, userId) } : null;
    return {
      id: intro.id,
      name: partner?.profile?.displayName ?? '',
      photoUrl: !ended && photo ? `letter-photos/${signLetterPhoto(this.photoSecret(), {
        letterId: intro.id, owner: partnerId === intro.userAId ? 'a' : 'b', n: 0, exp: now.getTime() + PHOTO_TOKEN_TTL_MS,
      })}` : null,
      connectedAt: connectedAt.toISOString(),
      ended,
      lastMessage: last ? toMessageDto(last, userId) : null,
      appointments: await appointmentDtos(this.prisma, intro.id, userId),
    };
  }

  private photoSecret(): string {
    return this.config.get<string>('SUPABASE_JWT_SECRET') ?? '';
  }
}

/** 메시지 시각 — 같은 시각이 겹쳐도 순서가 섞이지 않게 마지막 메시지 뒤로 민다 */
async function nextAt(tx: Tx, introductionId: string, now: Date): Promise<Date> {
  const last = await tx.personMessage.findFirst({ where: { introductionId }, orderBy: { createdAt: 'desc' } });
  return last && last.createdAt >= now ? new Date(last.createdAt.getTime() + 1) : now;
}

function toState(a: Appointment): AppointmentState {
  return { id: a.id, proposerId: a.proposerId, when: a.when, place: a.place, address: a.address, status: a.status as AppointmentStatusDto, replyToId: a.replyToId, revisionOfId: a.revisionOfId };
}

function asPlace(a: Appointment) {
  return { when: a.when.toISOString(), place: a.place, ...(a.address ? { address: a.address } : {}) };
}

function settle(outcome: 'endedEarly' | 'review' | null, now: Date) {
  return outcome ? { outcome, outcomeAt: now } : {};
}

function endKind(intro: Introduction, userId: string): RoomEndKindDto {
  if (intro.endReason === 'polite') return intro.endedBy === userId ? 'me' : 'them';
  if (intro.endReason === 'faded' && intro.endedBy === userId) return 'faded';
  if (intro.endReason === 'review' && intro.endedBy === userId) return 'me';
  return 'closed';
}

function toMessageDto(message: PersonMessage, userId: string): PersonMessageDto {
  const mine = message.senderId === userId;
  const kind = message.kind === 'proposal' || message.kind === 'notice' ? message.kind : null;
  return {
    id: message.id, from: mine ? 'me' : 'them', text: message.body, at: message.createdAt.toISOString(),
    ...(mine ? { clientId: message.clientId } : {}),
    ...(kind ? { kind } : {}),
    ...(kind && message.appointmentId ? { appointmentId: message.appointmentId } : {}),
  };
}

/** 대화방의 약속 전부 — 참석 답은 내 것만 읽는다 (하드룰 6) */
export async function appointmentDtos(db: Db, introductionId: string, userId: string): Promise<AppointmentDto[]> {
  const rows = await db.appointment.findMany({ where: { introductionId }, orderBy: { createdAt: 'asc' } });
  const mine = rows.length ? await db.appointmentSide.findMany({ where: { userId, appointmentId: { in: rows.map((a) => a.id) } } }) : [];
  return rows.map((a) => {
    const attendance = mine.find((side) => side.appointmentId === a.id)?.attendance;
    return {
      id: a.id,
      from: a.proposerId === userId ? 'me' : 'them',
      when: a.when.toISOString(),
      place: a.place,
      ...(a.address ? { address: a.address } : {}),
      ...(a.venueId ? { venueId: a.venueId } : {}),
      status: a.status as AppointmentStatusDto,
      ...(a.replyToId ? { replyTo: a.replyToId } : {}),
      ...(a.revisionOfId ? { revisionOf: a.revisionOfId } : {}),
      ...(attendance && (ATTENDANCE_KEYS as readonly string[]).includes(attendance) ? { myAttendance: attendance as AttendanceKey } : {}),
    };
  });
}
