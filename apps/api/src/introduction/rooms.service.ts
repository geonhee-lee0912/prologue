import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Introduction, IntroductionSide, PersonMessage, Prisma } from '@prisma/client';
import {
  type AppointmentDto,
  type AppointmentStatusDto,
  ATTENDANCE_KEYS,
  type AttendanceKey,
  ErrorCode,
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
import type { ReportTypeEnum } from '../safety/dto/create-report.dto';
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
      const last = await tx.personMessage.findFirst({ where: { introductionId: id }, orderBy: { createdAt: 'desc' } });
      const createdAt = last && last.createdAt >= now ? new Date(last.createdAt.getTime() + 1) : now;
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
      const last = await tx.personMessage.findFirst({ where: { introductionId: id }, orderBy: { createdAt: 'desc' } });
      const quietFor = last ? now.getTime() - last.createdAt.getTime() : 0;
      if (intro.outcome !== 'established' || !last || last.senderId !== userId || quietFor < POLICY.conduct.fadeNoticeDays * DAY_MS) {
        throw invalid('아직 알릴 수 있는 때가 아니에요.');
      }
      await tx.introduction.update({ where: { id }, data: { endedAt: now, endReason: 'faded', endedBy: userId } });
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
    const targetUserId = intro.userAId === userId ? intro.userBId : intro.userAId;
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
