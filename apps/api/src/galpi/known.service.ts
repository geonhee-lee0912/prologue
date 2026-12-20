import { Injectable, Logger } from '@nestjs/common';
import { GALPI_COPY, type ProfileFactKey, WIKI_PAGES, type WikiPageKey } from '@prologue/shared';
import { describeError } from '../common/describe-error';
import { PrismaService } from '../prisma/prisma.service';
import { isKnown } from './known';
import { orderedAt, saveGalpiLine } from './messages';
import { WikiService } from './wiki/wiki.service';

/**
 * 알게 된 순간을 표시하고 만날 지역을 묻는다 (AI 엔진 문서 5.4, 소개 준비 연결 설계).
 * 첫 리포트 편지는 쓰지 않는다(운영자 결정 12-20). 표시와 카드는 한 트랜잭션 — "알게 됐는데 카드가 없는" 상태가 남지 않는다
 */
@Injectable()
export class KnownService {
  private readonly logger = new Logger(KnownService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly wiki: WikiService,
  ) {}

  /** 처음 알게 된 순간에만 true. 두 곳에서 동시에 불러도 표시를 먼저 차지한 쪽만 카드를 넣는다 */
  async checkAndMarkKnown(userId: string, now = new Date()): Promise<boolean> {
    const state = await this.prisma.galpiState.findUnique({ where: { userId } });
    if (!state || state.knownAt) return false;

    const snapshot = await this.wiki.snapshot(userId);
    const claimCounts = Object.fromEntries(WIKI_PAGES.map((p) => [p, snapshot.pages[p].length])) as Record<WikiPageKey, number>;
    const factValues: Partial<Record<ProfileFactKey, string | null>> = {};
    for (const [key, fact] of Object.entries(snapshot.facts)) factValues[key as ProfileFactKey] = fact?.value ?? null;
    if (!isKnown({ userTurns: state.userTurns, claimCounts, factValues })) return false;

    try {
      const first = await this.prisma.$transaction(async (tx) => {
        const { count } = await tx.galpiState.updateMany({ where: { userId, knownAt: null }, data: { knownAt: now } });
        if (count === 0) return false;
        // now+2 이후에 놓는다 — 같은 now 로 부르는 버튼 답이 갈피의 답을 now+1 에 놓으므로 카드가 그 답 뒤에 온다.
        // 이미 더 늦은 말이 있으면 그 뒤 — 알게 됨 표시로 상태 행을 잠갔다 (PR 14 Codex 7차)
        const at = await orderedAt(tx, userId, new Date(now.getTime() + 2));
        await saveGalpiLine(tx, userId, { kind: 'emoticon', content: 'proud', expression: 'proud' }, at);
        await saveGalpiLine(tx, userId, { content: GALPI_COPY.meetingAreaAsk, quickReply: { type: 'meeting_area' } }, new Date(at.getTime() + 1));
        return true;
      });
      if (first) this.logger.log(`known user=${userId}`);
      return first;
    } catch (error) {
      // 원인(DB 오류 code 등)만 남긴다 — 오류 메시지는 쓰지 않는다 (CLAUDE.md 10.3)
      this.logger.warn(`known failed user=${userId} error=${describeError(error)}`);
      throw error;
    }
  }
}
