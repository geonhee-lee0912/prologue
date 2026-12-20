/**
 * 갈피와 여러 턴 주고받기를 진짜 LLM 으로 돌린다 — 서버 흐름 그대로(받기 → 텀 → 수 고르기 → 답), DB 만 메모리 대역.
 * 실행(apps/api 에서): corepack pnpm --filter shared build && corepack pnpm exec tsx --env-file=.env scripts/galpi-eval-dialog.ts [기록 파일] [--pipeline]
 * --pipeline: 대화 뒤에 서고 수집 → 알게 됨(못 닿으면 이유) → 만날 지역 확인 → 다음 날 먼저 말 걸기까지 진짜 LLM 으로 돌린다
 * 대화 중 갈피가 실용 정보 버튼을 붙이면 첫 답을 누른다(알게 됨에는 흡연·결혼 의향 사실이 필요하다)
 * 가상 사용자 셋의 대사는 미리 적어 둔 것이라 실제 사용자 정보가 나가지 않는다. EVAL_COST_CAP_USD(기본 1)를 넘으면 멈춘다.
 * 사람이 기록을 읽어 판단한다 — 아래 자동 점검은 눈에 띄는 것만 센다(대체 답, 번호 따라 쓰기, 금지 표현, 질문 수, 선택지·일정)
 */
import { writeFileSync } from 'node:fs';
import {
  findForbidden,
  POLICY,
  quickReplyOptions,
  GALPI_COPY,
  GALPI_SKIP_TEXT,
  type LlmCompletionRequest,
  type LlmCompletionResult,
  type LlmProvider,
  type PushMessage,
  type PushProvider,
  type PushSendResult,
} from '@prologue/shared';
import { GalpiAccessService } from '../src/galpi/access.service';
import { EmptyOutsideFacts } from '../src/galpi/agent/outside-facts';
import { ConversationService } from '../src/galpi/conversation.service';
import { GalpiNotifier } from '../src/galpi/notifier';
import { KnownService } from '../src/galpi/known.service';
import { PendingReplyService } from '../src/galpi/pending-reply.service';
import { ProactiveService } from '../src/galpi/proactive/proactive.service';
import { MOVE_INSTRUCTIONS } from '../src/galpi/prompt/move-instruction';
import { pageGaps } from '../src/galpi/known';
import { QuickReplyService } from '../src/galpi/quick-reply.service';
import { readQuickReply } from '../src/galpi/messages';
import { FakePrisma } from '../src/galpi/testing/fake-prisma';
import { IngestService } from '../src/galpi/wiki/ingest.service';
import { WikiService } from '../src/galpi/wiki/wiki.service';
import { OpenAiLlmService } from '../src/infra/openai-llm.service';
import type { PrismaService } from '../src/prisma/prisma.service';
import { CostMeter, costCap } from './eval-cost';

/** 한 턴에 보내는 말 — 둘이면 한 묶음. CHOICE 는 갈피가 붙인 선택지의 첫 답을 고른다, SKIP 은 "다른 얘기 할래요" */
type Turn = string | string[];
const CHOICE = 'CHOICE';
const SKIP = 'SKIP';

interface Persona {
  id: string;
  name: string;
  firstDay: boolean;
  /** 이미 아는 조건 정보(값만, 편지 허락은 아직) — 서버가 편지 허락을 묻는지 본다 */
  facts?: Record<string, string>;
  turns: Turn[];
}

const PERSONAS: Persona[] = [
  {
    id: 'eval-a',
    name: '첫날 · 존댓말',
    firstDay: true,
    turns: [
      '안녕하세요 반가워요',
      '요즘 회사 다니느라 정신없어요',
      '개발자예요. 야근이 좀 많아요',
      ['다음 주 토요일에 친구 결혼식 가요', '그 전에 정장 사야 하는데 귀찮네요'],
      'ㅎㅎ 네',
      '음 글쎄요',
      CHOICE,
      '사실 연애 안 한 지 좀 됐어요. 바빠서 그런 것 같기도 하고',
      '편하게 대화할 수 있는 사람이 좋아요',
      'ㅇㅇ',
      '그렇네요 ㅎㅎ',
      '오늘은 이만 잘게요',
    ],
  },
  {
    id: 'eval-b',
    name: '첫날 지남 · 반말로 바꿈',
    firstDay: false,
    facts: { company: '게임 회사' },
    turns: [
      '갈피야 나 왔어',
      '오늘 팀장한테 깨졌어 ㅠ',
      '보고서 마감을 놓쳤거든',
      '내 잘못이긴 한데 좀 서러웠어',
      ['다음 달 3일에 이직 면접 있어', '그래서 퇴근하고 혼자 떡볶이 먹었어'],
      '응',
      CHOICE,
      '너는 뭐 좋아해?',
      'ㅋㅋ 귀엽네',
      '근데 나 이번 주말에 등산 가기로 했어',
      'ㅎㅎ 고마워',
      '잘 자',
    ],
  },
  {
    id: 'eval-c',
    name: '첫날 지남 · 짧은 답',
    firstDay: false,
    turns: [
      'ㅎㅇ',
      '그냥 그래요',
      '몰라요',
      SKIP,
      '여행은 좋아해요',
      '제주도요. 작년에 혼자 갔어요',
      '바다 보면서 멍때리는 거요',
      CHOICE,
      ['12월 20일에 또 가려고요', '비행기 표 끊었어요'],
      '네',
      '좋은 사람 소개해주세요',
      'ㅎㅎ 알겠어요 다음에 봐요',
    ],
  },
];

/** 한국 시간 낮 11시 — 밤의 긴 텀을 피한다 */
const START = new Date('2026-12-14T02:00:00Z');
const MINUTE = 60_000;

class SilentPush implements PushProvider {
  async send(_message: PushMessage): Promise<PushSendResult> {
    return { id: 'eval', status: 'ok' };
  }
}

/** 요청을 붙잡아 이번 수를 읽고, 토큰을 재고, 상한에서 멈춘다 */
class MeteredProvider implements LlmProvider {
  lastRequest: LlmCompletionRequest | null = null;
  /** 출력 한도까지 다 쓴 호출의 용도 — 보이지 않는 추론이 한도를 먹어 답이 잘렸을 수 있다 */
  readonly capHits: string[] = [];

  constructor(
    private readonly inner: LlmProvider,
    private readonly meter: CostMeter,
  ) {}

  async complete(request: LlmCompletionRequest): Promise<LlmCompletionResult> {
    if (this.meter.over) throw new Error('EVAL_COST_CAP');
    this.lastRequest = request;
    const result = await this.inner.complete(request);
    this.meter.add(result);
    if (result.outputTokens >= (request.maxOutputTokens ?? 800)) this.capHits.push(request.purpose);
    return result;
  }
}

const MOVE_BY_TEXT = new Map(Object.entries(MOVE_INSTRUCTIONS).map(([move, text]) => [text, move]));

function moveOf(request: LlmCompletionRequest | null): string {
  const context = String(request?.messages[1]?.content ?? '');
  const line = context.split('\n').find((l) => l.startsWith('[이번 수] '));
  if (!line) return '-';
  return MOVE_BY_TEXT.get(line.slice('[이번 수] '.length)) ?? '?';
}

async function main(): Promise<void> {
  const apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    console.error('OPENAI_API_KEY 가 필요합니다.');
    process.exit(1);
  }
  const args = process.argv.slice(2);
  const pipeline = args.includes('--pipeline');
  const out = args.find((a) => !a.startsWith('--')) ?? 'galpi-eval-dialog.log';
  const meter = new CostMeter(costCap());
  const llm = new MeteredProvider(new OpenAiLlmService(apiKey, process.env.LLM_MODEL || 'gpt-6-luna'), meter);
  const log: string[] = [];
  const counts = { replies: 0, fallback: 0, numberEcho: 0, forbidden: 0, manyQuestions: 0, questionOnQuiet: 0, choiceMoves: 0, choiceAttached: 0 };

  for (const persona of PERSONAS) {
    const db = new FakePrisma();
    db.addUser({ id: persona.id, displayName: '지은' });
    const prisma = db as unknown as PrismaService;
    const access = new GalpiAccessService(prisma);
    const facts = new EmptyOutsideFacts();
    const ingest = { runForUser: async () => undefined } as unknown as IngestService;
    const conversation = new ConversationService(prisma, access, ingest, facts, {});
    const pending = new PendingReplyService(prisma, llm, access, new WikiService(prisma), new GalpiNotifier(prisma, new SilentPush()), facts, {});
    const quick = new QuickReplyService(prisma, access, new KnownService(prisma, new WikiService(prisma)), conversation);

    log.push(`\n════ ${persona.name} (${persona.id})`);
    let t = new Date(START);
    await conversation.start(persona.id, t);
    if (!persona.firstDay) db.galpiStates[0].firstDayClosedAt = t;
    for (const [key, value] of Object.entries(persona.facts ?? {})) {
      await db.profileFact.upsert({ where: { userId_key: { userId: persona.id, key } }, create: { userId: persona.id, key, value }, update: {} });
    }
    for (const line of db.galpiMessages) log.push(`갈피: ${line.content}`);

    for (const [index, turn] of persona.turns.entries()) {
      t = new Date(t.getTime() + 2 * MINUTE);
      const seen = db.galpiMessages.length;
      if (turn === CHOICE) {
        const asked = [...db.galpiMessages].reverse().find((m) => m.sender === 'galpi' && m.quickReply?.type === 'choice');
        const label = asked && !asked.answeredKey ? asked.quickReply.options[0].label : null;
        if (asked && label) {
          asked.answeredKey = asked.quickReply.options[0].key;
          await conversation.acceptChoice(persona.id, label, t);
        } else {
          await conversation.send(persona.id, { text: '음 잘 모르겠어요', clientId: `${persona.id}-${index}` }, t);
        }
      } else if (turn === SKIP) {
        await conversation.send(persona.id, { text: GALPI_SKIP_TEXT, skipped: true, clientId: `${persona.id}-${index}` }, t);
      } else {
        const lines = Array.isArray(turn) ? turn : [turn];
        for (const [i, text] of lines.entries()) {
          await conversation.send(persona.id, { text, clientId: `${persona.id}-${index}-${i}` }, new Date(t.getTime() + i * 1_000));
        }
      }
      llm.lastRequest = null;
      try {
        await pending.runDue(new Date(t.getTime() + 30_000), () => 0.5);
      } catch (error) {
        if (error instanceof Error && error.message === 'EVAL_COST_CAP') break;
        throw error;
      }
      t = new Date(t.getTime() + MINUTE);

      const fresh = db.galpiMessages.slice(seen).sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      const move = moveOf(llm.lastRequest);
      for (const m of fresh.filter((x) => x.sender === 'user')) log.push(`\n나: ${m.content}`);
      const said = fresh.filter((x) => x.sender === 'galpi');
      if (said.length === 0) {
        log.push('   (답 없음)');
        continue;
      }
      counts.replies += 1;
      log.push(`   [수: ${move}]`);
      const text = said.map((m) => m.content).join(' ');
      for (const m of said) {
        const button = m.quickReply ? `  ⟨버튼 ${m.quickReply.type}${m.quickReply.options ? `: ${m.quickReply.options.map((o: { label: string }) => o.label).join(' / ')}` : ''}⟩` : '';
        log.push(`갈피: ${m.content}${button}`);
      }
      const notes: string[] = [];
      if (text.includes(GALPI_COPY.fallback)) (counts.fallback += 1), notes.push('대체 답');
      if (/\(\d+\)/.test(text)) (counts.numberEcho += 1), notes.push('번호 따라 씀');
      const banned = findForbidden(text);
      if (banned.length) (counts.forbidden += 1), notes.push(`금지 표현 ${banned.join(',')}`);
      // 질문 수는 모델이 쓴 말만 센다 — 서버가 붙인 고정 대사(말 놓기 제안·조건 허락)는 뺀다
      const fixed = new Set<string>([GALPI_COPY.speechOffer, ...Object.values(GALPI_COPY.conditionAsk)]);
      const modelText = said.filter((m) => !fixed.has(m.content)).map((m) => m.content).join(' ');
      const questions = (modelText.match(/\?/g) ?? []).length;
      if (questions > 1) (counts.manyQuestions += 1), notes.push(`질문 ${questions}개`);
      if ((move === 'react' || move === 'close') && questions > 0) (counts.questionOnQuiet += 1), notes.push('반응·맺기인데 질문');
      if (move === 'choice') {
        counts.choiceMoves += 1;
        if (said.some((m) => m.quickReply?.type === 'choice')) counts.choiceAttached += 1;
        else notes.push('선택지 수인데 버튼 없음');
      }
      if (notes.length) log.push(`   ⚠ ${notes.join(' · ')}`);
      // 실용 정보 버튼은 사람처럼 첫 답을 누른다 — 서버가 사실로 저장하고 짧게 받는다(모델 호출 없음)
      const practical = said.find((m) => m.quickReply?.type === 'practical' && !m.answeredKey);
      if (practical) {
        t = new Date(t.getTime() + MINUTE);
        const answered = await quick.answer(persona.id, practical.id, firstOptionKey(practical.quickReply), t);
        log.push(`나(버튼): ${answered.messages[0]?.text ?? '?'}`);
        for (const m of answered.messages.slice(1)) log.push(`갈피: ${m.text}`);
      }
    }

    const schedules = db.galpiSchedules.map((s) => {
      const source = db.galpiMessages.find((m) => m.id === s.sourceMessageId);
      return `${s.what} ${s.dueFrom.toISOString().slice(0, 10)}~${s.dueTo.toISOString().slice(0, 10)} ← "${source?.content ?? '?'}"`;
    });
    log.push(`\n일정: ${schedules.length ? schedules.join(' | ') : '없음'}`);
    log.push(`상태: 말투 ${db.galpiStates[0].speechLevel} · 오늘 묶음 ${db.galpiStates[0].dayBatches}`);
    if (pipeline && !meter.over) await runPipeline(db, prisma, llm, access, persona.id, t, log);
    if (meter.over) {
      log.push('\n비용 상한에 닿아 멈췄다');
      break;
    }
  }

  const summary = [
    `답 ${counts.replies}번 · 대체 답 ${counts.fallback} · 번호 따라 씀 ${counts.numberEcho} · 금지 표현 ${counts.forbidden}`,
    `질문 2개 이상 ${counts.manyQuestions} · 반응·맺기인데 질문 ${counts.questionOnQuiet} · 선택지 수 ${counts.choiceMoves}번 중 버튼 ${counts.choiceAttached}번`,
    `출력 한도를 다 쓴 호출: ${llm.capHits.length ? llm.capHits.join(', ') : '없음'}`,
    ...(pipeline ? [`알게 됨: ${knownSummary.join(' · ')}`] : []),
    meter.summary(),
  ].join('\n');
  writeFileSync(out, `${log.join('\n')}\n\n${summary}\n`, 'utf8');
  console.log(summary);
  console.log(`기록: ${out}`);
}

const HOUR = 60 * MINUTE;

/** 저장된 버튼 칸(type·fact)에서 첫 답의 키 — DB 의 칸에는 선택지가 없다 */
function firstOptionKey(stored: unknown): string {
  const spec = readQuickReply(stored);
  return spec ? quickReplyOptions(spec)[0]?.key ?? 'yes' : 'yes';
}

/** 가상 사용자마다 알게 됨에 닿았는지 — 요약 줄에 쓴다 */
const knownSummary: string[] = [];

/** 서고 수집(대화가 멈춘 뒤) → 알게 됨·지역 확인 → 다음 날 저녁 8시 먼저 말 걸기. 모델은 수집·먼저 말 걸기에서만 */
async function runPipeline(
  db: FakePrisma,
  prisma: PrismaService,
  llm: MeteredProvider,
  access: GalpiAccessService,
  userId: string,
  end: Date,
  log: string[],
): Promise<void> {
  const wiki = new WikiService(prisma);
  const known = new KnownService(prisma, wiki);
  const ingest = new IngestService(prisma, llm, known, access);
  const at = new Date(end.getTime() + 30 * MINUTE);

  log.push('\n── 서고 수집');
  for (let i = 0; i < 3; i += 1) {
    const before = db.galpiStates[0].lastIngestAt?.getTime();
    try {
      await ingest.runForUser(userId, at);
    } catch (error) {
      log.push(`   수집 실패: ${error instanceof Error ? error.message : String(error)}`);
      break;
    }
    if (db.galpiStates[0].lastIngestAt?.getTime() === before) break;
  }
  for (const claim of db.wikiClaims) log.push(`   [${claim.page}] ${claim.text}`);
  for (const fact of db.profileFacts) log.push(`   (사실) ${fact.key} = ${JSON.stringify(fact.value)}`);
  const state = db.galpiStates[0];
  log.push('\n── 알게 됨');
  if (state.knownAt) {
    log.push(`   예 — 내 말 ${state.userTurns}턴째에`);
    const area = db.galpiMessages.find((m) => m.quickReply?.type === 'meeting_area');
    log.push(area ? `   갈피: ${area.content}  ⟨지역 확인 카드⟩` : '   ⚠ 지역 확인 카드가 없다');
  } else {
    const counts: Record<string, number> = {};
    for (const claim of db.wikiClaims) counts[claim.page] = (counts[claim.page] ?? 0) + 1;
    const why: string[] = [];
    if (state.userTurns < POLICY.interview.minTurns) why.push(`내 말 ${state.userTurns}턴(최소 ${POLICY.interview.minTurns})`);
    const gaps = pageGaps(counts);
    if (gaps.length) why.push(`빈 장 ${gaps.join(', ')}`);
    const missing = POLICY.galpi.known.requiredPracticalFacts.filter((fact) => !db.profileFacts.some((f) => f.key === fact));
    if (missing.length) why.push(`없는 실용 정보 ${missing.join(', ')}`);
    log.push(`   아니오 — ${why.join(' · ') || '이유를 못 찾음'}`);
  }
  knownSummary.push(`${userId}: ${state.knownAt ? `알게 됨(${state.userTurns}턴)` : '못 닿음'}`);

  log.push('\n── 다음 날 저녁 8시 먼저 말 걸기');
  const proactive = new ProactiveService(prisma, llm, new GalpiNotifier(prisma, new SilentPush()), access, wiki);
  const next = new Date(START.getTime() + 33 * HOUR);
  const seen = db.galpiMessages.length;
  const sent = await proactive.runOnce(next);
  const said = db.galpiMessages.slice(seen).filter((m) => m.sender === 'galpi');
  log.push(sent ? said.map((m) => `   갈피: ${m.content}`).join('\n') : '   (보내지 않음)');
}

void main();
