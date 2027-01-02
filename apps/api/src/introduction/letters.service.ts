import { HttpStatus, Inject, Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Introduction, IntroductionSide, Prisma } from '@prisma/client';
import {
  CONDITION_FACTS,
  ErrorCode,
  GALPI_COPY,
  type IntroductionStandingDto,
  LETTER_STORY_MAX,
  type LetterAnswerInput,
  type LetterDto,
  type LetterPartnerDto,
  type LettersDto,
  type LetterStatusDto,
  type LetterStoryChangeInput,
  type LetterStoryDto,
  PHOTO_STORAGE_PROVIDER,
  type PhotoStorage,
  POLICY,
  PROFILE_ITEMS,
  redactContacts,
  scrubForStorage,
} from '@prologue/shared';
import { AppException } from '../common/exceptions/app.exception';
import { GalpiAccessService } from '../galpi/access.service';
import { advanceLastUserMessageAt, orderedAt } from '../galpi/messages';
import { GalpiNotifier } from '../galpi/notifier';
import { profileLines } from '../galpi/prompt/reply-prompt';
import { PrismaService } from '../prisma/prisma.service';
import { currentUserId } from '../users/rejoin';
import { ConductService } from './conduct.service';
import { appendGalpiLine, clearClosedText } from './introduction.service';
import { signLetterPhoto, verifyLetterPhoto } from './letter-photo-token';
import { AGE_FIELDS, ageOf } from '../users/age';

const HOUR_MS = 3_600_000;
/** 닫힌 편지를 "닫혔어요"로 보여 주는 시간 — 그 뒤에는 목록에서 사라진다 (편지함 금지) */
const CLOSED_VISIBLE_MS = 24 * HOUR_MS;
/** 사진 표의 기한 — 편지를 다시 받으면 새 표가 온다 */
const PHOTO_TOKEN_TTL_MS = 60 * 60 * 1000;
const MAX_STORIES = 5;
const STORY_ID = /^[A-Za-z0-9_-]{1,40}$/;

type Tx = Prisma.TransactionClient;
type StoryState = LetterStoryDto['state'];
interface StoredStory {
  id: string;
  text: string;
  state: StoryState;
  previous?: { text: string; state: StoryState };
}

function readStories(value: Prisma.JsonValue): StoredStory[] {
  return Array.isArray(value) ? (value as unknown as StoredStory[]) : [];
}

const notFound = () => new AppException(ErrorCode.LETTER_NOT_FOUND, '편지를 찾을 수 없어요.', HttpStatus.NOT_FOUND);
const closed = () => new AppException(ErrorCode.LETTER_CLOSED, '이미 닫힌 편지예요.', HttpStatus.CONFLICT);
const notReady = (message: string) => new AppException(ErrorCode.LETTER_NOT_READY, message, HttpStatus.CONFLICT);
const answered = () => new AppException(ErrorCode.LETTER_ANSWERED, '이미 답한 편지예요.', HttpStatus.CONFLICT);
const invalid = (message: string) => new AppException(ErrorCode.VALIDATION_ERROR, message, HttpStatus.BAD_REQUEST);

/**
 * 편지 — 읽기·공개 허락·내 이야기·수락·넘기기·소개 쉬기 (소개 엔진과 편지 설계 3·5·6장).
 * 응답에는 상대 내부 ID·근거·넘긴 이유·상대에게 보이는 이유가 없다 (하드룰 2, AGENTS.md 10.2)
 */
@Injectable()
export class LettersService {
  private readonly logger = new Logger(LettersService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly notifier: GalpiNotifier,
    @Inject(PHOTO_STORAGE_PROVIDER) private readonly storage: PhotoStorage,
    private readonly access: GalpiAccessService,
    private readonly config: ConfigService,
    private readonly conduct: ConductService,
  ) {}

  /**
   * 사진 표로 상대 사진 한 장 — 편지가 살아 있고 둘 다 공개를 허락했을 때만. 아니면 찾을 수 없음.
   * 로그인 없이 부른다(사진 주소로 쓴다). 표에는 편지 ID·쪽·순서·기한만 있다
   */
  async photo(token: string, now = new Date()): Promise<{ bytes: Buffer; contentType: string }> {
    const ticket = verifyLetterPhoto(this.photoSecret(), token, now);
    if (!ticket) throw notFound();
    const intro = await this.prisma.introduction.findUnique({ where: { id: ticket.letterId } });
    if (!intro) throw notFound();
    // 대화가 끝난 연결(endedAt)의 편지는 닫혔다 — 사진도 사라진다 (사람과의 대화 설계 4.8)
    const live = (intro.status === 'connected' && !intro.endedAt) || (intro.status === 'open' && intro.expiresAt > now);
    const sides = await this.prisma.introductionSide.findMany({ where: { introductionId: intro.id } });
    if (!live || sides.length !== 2 || sides.some((side) => !side.sharedAt) || (await cutOff(this.prisma, intro))) throw notFound();
    const photos = await this.visiblePhotos(ticket.owner === 'a' ? intro.userAId : intro.userBId);
    const photo = photos[ticket.n];
    const file = photo ? await this.storage.read(photo.storageKey) : null;
    if (!file) throw notFound();
    return file;
  }

  private photoSecret(): string {
    return this.config.get<string>('SUPABASE_JWT_SECRET') ?? '';
  }

  /** 대표 사진이 첫 장, 나머지는 순서대로 — 대표를 바꿔도 순서 칸은 그대로라서 따로 앞에 둔다 */
  private async visiblePhotos(userId: string) {
    const photos = await this.prisma.photo.findMany({ where: { userId, deletedAt: null, reviewStatus: { not: 'rejected' } }, orderBy: { sortOrder: 'asc' } });
    return [...photos.filter((p) => p.isMain), ...photos.filter((p) => !p.isMain)];
  }

  async list(userId: string, now = new Date()): Promise<LettersDto> {
    await this.access.assertVerified(userId);
    const [user, mine] = await Promise.all([
      this.prisma.user.findUnique({ where: { id: userId }, select: { introductionsPaused: true } }),
      this.prisma.introductionSide.findMany({ where: { userId } }),
    ]);
    const intros = await this.prisma.introduction.findMany({ where: { id: { in: mine.map((s) => s.introductionId) } }, orderBy: { sentAt: 'desc' } });
    const visible = intros.filter((i) => i.status === 'open' || i.status === 'connected' || (i.closedAt && now.getTime() - i.closedAt.getTime() < CLOSED_VISIBLE_MS));
    const letters = await Promise.all(visible.map((intro) => this.toDto(intro, userId, now)));
    return { letters, paused: user?.introductionsPaused ?? false, standing: await this.conduct.standing(userId, now) };
  }

  async share(userId: string, id: string, now = new Date()): Promise<LetterDto> {
    await this.access.assertVerified(userId);
    await this.prisma.$transaction(async (tx) => {
      const { mine } = await this.lockOpen(tx, userId, id, now);
      if (!mine.sharedAt) await tx.introductionSide.update({ where: { id: mine.id }, data: { sharedAt: now } });
    });
    return this.reload(userId, id, now);
  }

  async changeStory(userId: string, id: string, storyId: string, change: LetterStoryChangeInput, now = new Date()): Promise<LetterDto> {
    await this.access.assertVerified(userId);
    if (!STORY_ID.test(storyId)) throw invalid('이야기를 찾을 수 없어요.');
    await this.prisma.$transaction(async (tx) => {
      // 내 쪽 기록을 먼저 잠근다 — 연달아 온 변경이 같은 옛 목록을 읽고 서로 덮어쓰지 않게(잠근 뒤 읽으면 앞 변경이 보인다)
      await tx.introductionSide.updateMany({ where: { introductionId: id, userId }, data: { userId } });
      const { intro, mine } = await this.load(tx, userId, id);
      const editable = intro.status === 'connected' || (intro.status === 'open' && intro.expiresAt > now);
      if (!editable || (await cutOff(tx, intro))) throw closed();
      const list = readStories(mine.stories);
      const current = list.find((s) => s.id === storyId);
      let next: { text: string; state: StoryState };
      if (change.kind === 'approve') {
        const text = typeof change.text === 'string' ? change.text.trim() : '';
        if (!text || [...text].length > LETTER_STORY_MAX) throw invalid(`이야기는 1~${LETTER_STORY_MAX}자로 써 주세요.`);
        if (!current && list.length >= MAX_STORIES) throw invalid(`이야기는 ${MAX_STORIES}개까지 담을 수 있어요.`);
        next = { text: scrubForStorage(text).text, state: 'approved' };
      } else if (change.kind === 'omit') {
        if (!current) throw invalid('이야기를 찾을 수 없어요.');
        next = { text: current.text, state: 'omitted' };
      } else if (change.kind === 'undo') {
        if (!current?.previous) throw invalid('되돌릴 것이 없어요.');
        next = current.previous;
      } else {
        throw invalid('알 수 없는 변경이에요.');
      }
      const revision: StoredStory = {
        id: storyId,
        ...next,
        ...(current && change.kind !== 'undo' ? { previous: { text: current.text, state: current.state } } : {}),
      };
      const stories = current ? list.map((s) => (s === current ? revision : s)) : [...list, revision];
      await tx.introductionSide.update({ where: { id: mine.id }, data: { stories: stories as unknown as Prisma.InputJsonValue } });
    });
    return this.reload(userId, id, now);
  }

  /**
   * 편지 상대를 차단한다 — 앱은 상대의 내부 ID 를 모르므로 편지 번호로 받는다.
   * 차단된 사이의 편지는 양쪽 모두 닫힌 것으로 보이고(cutOff), 매시 정리가 닫는다. 안전 기능이라 인증 상태와 상관없이 받는다
   */
  async block(userId: string, id: string, now = new Date()): Promise<LetterDto> {
    await this.prisma.$transaction(async (tx) => {
      const { intro } = await this.load(tx, userId, id);
      const partnerId = intro.userAId === userId ? intro.userBId : intro.userAId;
      // 상대가 탈퇴하고 다시 가입했으면 지금 계정도 함께 막는다
      for (const blockedId of new Set([partnerId, await currentUserId(tx, partnerId)])) {
        if (!(await tx.block.findFirst({ where: { blockerId: userId, blockedId } }))) await tx.block.create({ data: { blockerId: userId, blockedId } });
      }
    });
    this.logger.log(`letter block: ${id} (blocker=${userId})`);
    return this.reload(userId, id, now);
  }

  async answer(userId: string, id: string, input: LetterAnswerInput, now = new Date()): Promise<LetterDto> {
    await this.access.assertVerified(userId);
    if (input.answer === 'accept') return this.accept(userId, id, now);
    if (input.answer === 'pass') return this.pass(userId, id, typeof input.reason === 'string' ? input.reason : undefined, now);
    throw invalid('알 수 없는 답이에요.');
  }

  async setPaused(userId: string, paused: boolean): Promise<{ paused: boolean }> {
    await this.access.assertVerified(userId);
    await this.prisma.user.update({ where: { id: userId }, data: { introductionsPaused: paused } });
    return { paused };
  }

  /** 만남에 관한 안내에 사정 보내기 — 한 번만. 이미 보냈으면 지금 상태를 돌려준다 (무시·노쇼·기다림 설계 5.1) */
  async sendNoShowAppeal(userId: string, text: string, now = new Date()): Promise<IntroductionStandingDto> {
    await this.access.assertVerified(userId);
    const trimmed = text.trim();
    if (!trimmed || [...trimmed].length > POLICY.conduct.noShowAppealMaxChars) throw invalid(`사정은 ${POLICY.conduct.noShowAppealMaxChars}자까지 적을 수 있어요.`);
    await this.conduct.appeal(userId, trimmed, now);
    return this.conduct.standing(userId, now);
  }

  /** 상대에게 가는 내 편지에서 이야기를 사진보다 먼저 (같은 설계 6.4) */
  async setLeadWithStory(userId: string, on: boolean): Promise<{ leadWithStory: boolean }> {
    await this.access.assertVerified(userId);
    await this.prisma.user.update({ where: { id: userId }, data: { leadWithStory: on } });
    return { leadWithStory: on };
  }

  private async accept(userId: string, id: string, now: Date): Promise<LetterDto> {
    const connected = await this.prisma.$transaction(async (tx) => {
      const { intro, mine, theirs } = await this.lockOpen(tx, userId, id, now);
      if (!mine.sharedAt || !theirs.sharedAt) throw notReady('두 분 다 프로필 공개를 허락한 뒤에 수락할 수 있어요.');
      await this.setAnswer(tx, mine.id, 'accept', now);
      if (theirs.answer !== 'accept') return null;
      await tx.introduction.update({ where: { id: intro.id }, data: { status: 'connected', connectedAt: now } });
      return Promise.all([intro.userAId, intro.userBId].map((u) => appendGalpiLine(tx, u, GALPI_COPY.letter.connected, now)));
    });
    if (connected) await Promise.all(connected.map((line) => this.notifier.notify(line.userId, line, 'letter-connected')));
    return this.reload(userId, id, now);
  }

  /** 넘긴 이유는 내 갈피 말로 남아 서고로 간다. 상대에게는 넘김만 (하드룰 2) */
  private async pass(userId: string, id: string, reason: string | undefined, now: Date): Promise<LetterDto> {
    await this.prisma.$transaction(async (tx) => {
      const { intro, mine, theirs } = await this.lockOpen(tx, userId, id, now);
      await this.setAnswer(tx, mine.id, 'pass', now);
      await tx.introduction.update({ where: { id: intro.id }, data: { status: 'passed', closedAt: now, closedReason: 'pass' } });
      await clearClosedText(tx, intro.id);
      await appendGalpiLine(tx, theirs.userId, GALPI_COPY.letter.partnerPassed, now);
      const text = reason?.trim();
      if (text) {
        const scrubbed = scrubForStorage(text.slice(0, 1000));
        await tx.galpiMessage.create({
          data: { userId, sender: 'user', content: scrubbed.text, sensitiveCategories: scrubbed.categories, createdAt: await orderedAt(tx, userId, now) },
        });
        await advanceLastUserMessageAt(tx, userId, now);
        await appendGalpiLine(tx, userId, GALPI_COPY.letter.passThanks, now);
      } else {
        await appendGalpiLine(tx, userId, GALPI_COPY.letter.passAsk, now);
      }
    });
    return this.reload(userId, id, now);
  }

  private async setAnswer(tx: Tx, sideId: string, answer: 'accept' | 'pass', now: Date): Promise<void> {
    const { count } = await tx.introductionSide.updateMany({ where: { id: sideId, answer: null }, data: { answer, answeredAt: now } });
    if (count === 0) throw answered();
  }

  /**
   * 열린 편지를 잠근다 — 편지 행을 먼저 고쳐(같은 값) 겹친 요청이 차례로 돌게 한다. 두 사람이 동시에 수락해도
   * 뒤에 도는 쪽이 앞의 수락을 읽어 연결한다. 기한이 지났으면(아직 닫는 회차 전이어도) 닫힌 편지다
   */
  private async lockOpen(tx: Tx, userId: string, id: string, now: Date) {
    const loaded = await this.load(tx, userId, id);
    const { count } = await tx.introduction.updateMany({ where: { id, status: 'open', expiresAt: { gt: now } }, data: { status: 'open' } });
    if (count === 0 || (await cutOff(tx, loaded.intro))) throw closed();
    return this.load(tx, userId, loaded.intro.id);
  }

  private async load(tx: Pick<Tx, 'introduction' | 'introductionSide'>, userId: string, id: string) {
    const intro = await tx.introduction.findUnique({ where: { id } });
    if (!intro || (intro.userAId !== userId && intro.userBId !== userId)) throw notFound();
    const sides = await tx.introductionSide.findMany({ where: { introductionId: id } });
    const mine = sides.find((s) => s.userId === userId);
    const theirs = sides.find((s) => s.userId !== userId);
    if (!mine || !theirs) throw notFound();
    return { intro, mine, theirs };
  }

  private async reload(userId: string, id: string, now: Date): Promise<LetterDto> {
    const intro = await this.prisma.introduction.findUnique({ where: { id } });
    if (!intro) throw notFound();
    return this.toDto(intro, userId, now);
  }

  private async toDto(intro: Introduction, userId: string, now: Date): Promise<LetterDto> {
    const { mine, theirs } = await this.load(this.prisma, userId, intro.id);
    const status = statusOf(intro, mine, now, await cutOff(this.prisma, intro));
    const live = status === 'open' || status === 'connected';
    const partner = live && mine.sharedAt && theirs.sharedAt ? await this.partnerView(intro, theirs, now) : null;
    return {
      id: intro.id,
      status,
      sentAt: intro.sentAt.toISOString(),
      expiresAt: intro.expiresAt.toISOString(),
      why: live ? mine.why : null,
      offPreference: live ? mine.offPreference : null,
      mySharing: mine.sharedAt !== null,
      partnerSharing: theirs.sharedAt !== null,
      myAnswer: mine.answer === 'accept' || mine.answer === 'pass' ? mine.answer : null,
      myStories: live ? readStories(mine.stories).map((s) => ({ id: s.id, text: s.text, state: s.state, ...(s.previous ? { previous: s.previous } : {}) })) : [],
      partner,
    };
  }

  /** 상대가 편지에 공개한 것만 — 사진(거절 빼고)·실용 정보·신뢰 배지·허락한 조건·담은 이야기 */
  private async partnerView(intro: Introduction, side: IntroductionSide, now: Date): Promise<LetterPartnerDto> {
    const [user, photos, facts] = await Promise.all([
      this.prisma.user.findUnique({
        where: { id: side.userId },
        select: { ...AGE_FIELDS, region1: true, leadWithStory: true, profile: { select: { displayName: true } }, auth: { select: { identityVerified: true } } },
      }),
      this.visiblePhotos(side.userId),
      this.prisma.profileFact.findMany({ where: { userId: side.userId }, select: { key: true, value: true, letterAllowed: true } }),
    ]);
    const byKey = (keep: (key: string, letterAllowed: boolean | null) => boolean) =>
      Object.fromEntries(facts.filter((f) => keep(f.key, f.letterAllowed)).map((f) => [f.key, { value: f.value }]));
    const kinds = PROFILE_ITEMS as Record<string, { kind: string }>;
    return {
      name: user?.profile?.displayName ?? '',
      age: user ? ageOf(user, now) : 0,
      area: user?.region1 ?? '',
      // 저장소 서명 주소에는 사용자 내부 ID 로 시작하는 경로가 들어간다 — 편지 사진 표로만 준다 (앱이 API 주소를 붙인다)
      photoUrls: photos.map((_, n) => `letter-photos/${signLetterPhoto(this.photoSecret(), {
        letterId: intro.id, owner: side.userId === intro.userAId ? 'a' : 'b', n, exp: now.getTime() + PHOTO_TOKEN_TTL_MS,
      })}`),
      // 자기소개 같은 자유 글에 적은 연락처는 지운다 — 연락처는 서로 동의 전까지 어떤 응답에도 없다 (AGENTS.md 10.1)
      practical: profileLines(byKey((key) => kinds[key]?.kind === 'practical' && key !== 'area')).map(redactContacts),
      badges: user?.auth?.identityVerified ? ['신원 인증'] : [],
      allowedConditions: profileLines(byKey((key, allowed) => (CONDITION_FACTS as readonly string[]).includes(key) && allowed === true)),
      stories: readStories(side.stories).filter((s) => s.state === 'approved').map((s) => s.text),
      leadWithStory: user?.leadWithStory ?? false,
    };
  }
}

/**
 * 차단(어느 쪽이든)·탈퇴·정지로 끊긴 사이 — 열렸거나 연결된 편지도 닫힌 것으로 다룬다.
 * 왜 닫혔는지는 보이지 않는다 (AGENTS.md 10.2 차단 여부의 상세). 매시 회차가 편지를 실제로 닫는다
 */
export async function cutOff(db: Pick<Tx, 'user' | 'block'>, intro: Pick<Introduction, 'userAId' | 'userBId'>): Promise<boolean> {
  const { userAId: a, userBId: b } = intro;
  const active = await db.user.findMany({ where: { id: { in: [a, b] }, status: 'active' }, select: { id: true } });
  if (active.length !== 2) return true;
  const block = (await db.block.findFirst({ where: { blockerId: a, blockedId: b } })) ?? (await db.block.findFirst({ where: { blockerId: b, blockedId: a } }));
  return block !== null;
}

function statusOf(intro: Introduction, mine: IntroductionSide, now: Date, cut: boolean): LetterStatusDto {
  if (intro.status === 'passed') return mine.answer === 'pass' ? 'passed' : 'partnerPassed';
  // 끊긴 연결과 대화가 끝난 연결은 닫힌 편지 — 상대 프로필·사진이 사라진다 (편지는 관계를 따라간다).
  // 대화가 끝난 것은 따로 알린다 — 나가서 대화방이 없어져도 앱이 "기한이 지나"가 아니라 "닫힌 편지"로 보이게
  if (cut) return 'expired';
  if (intro.endedAt) return 'ended';
  if (intro.status === 'connected') return 'connected';
  if (intro.status === 'expired' || intro.expiresAt <= now) return 'expired';
  return 'open';
}
