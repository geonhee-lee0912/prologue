import { FORBIDDEN_EXPRESSIONS, type WikiPageKey } from '@prologue/shared';
import { describe, expect, it } from 'vitest';
import { GALPI_SYSTEM_PROMPT } from './system-prompt';
import { MOVE_INSTRUCTIONS } from './move-instruction';
import { buildContext, buildReplyMessages, profileLines, type ReplyPromptInput, type TurnDirection } from './reply-prompt';
import { REPORT_SYSTEM_PROMPT } from '../report/report.prompt';

const emptyPages = (): Record<WikiPageKey, string[]> => ({
  now: [],
  people: [],
  relationship: [],
  met: [],
  attraction: [],
  next_topics: [],
});

const input = (over: Partial<ReplyPromptInput> = {}): ReplyPromptInput => ({
  speechLevel: 'mixed',
  known: false,
  pages: emptyPages(),
  gaps: ['now', 'people', 'relationship'],
  missingPractical: ['smoking', 'marriage_intent', 'children_intent'],
  askableConditions: [],
  flags: { sensitiveJustNow: false, skipped: false },
  history: [{ sender: 'user', text: '퇴근하고 걸어요' }],
  turn: null,
  profile: [],
  ...over,
});

const turn = (over: Partial<TurnDirection> = {}): TurnDirection => ({ move: 'follow', firstDayClose: false, busyReason: null, limitClose: false, today: '2026-12-13', ...over });

describe('갈피 고정 시스템 프롬프트', () => {
  it('친구처럼 알아가기·반존대·서고 규칙·JSON 형식을 담는다', () => {
    for (const phrase of ['인터뷰가 아니다', '반존대', '서고에는 갈피만 들어간다', 'JSON', '{name}', '민감정보를 먼저 묻지 않는다']) {
      expect(GALPI_SYSTEM_PROMPT).toContain(phrase);
    }
  });

  it('금지 표현을 전부 담는다', () => {
    for (const word of FORBIDDEN_EXPRESSIONS) expect(GALPI_SYSTEM_PROMPT).toContain(word);
  });

  it('외모 조언은 사용자가 먼저 물을 때만 한다 — 평가하지 않는다는 규칙 1 곁에 (갈피 문서 3.6 ②, AI 엔진 문서 4.1)', () => {
    const line = '외모에 관한 조언(사진·옷차림·생김새)은 사용자가 먼저 물을 때만 한다';
    expect(GALPI_SYSTEM_PROMPT).toContain(line);
    const lines = GALPI_SYSTEM_PROMPT.split('\n');
    expect(lines[lines.findIndex((l) => l.startsWith('1. 사람을 평가하거나 비교하지 않는다')) + 1]).toContain(line);
  });

  it('취향 목록과 이해를 보여 주는 법을 담는다 (에이전트 설계 3.3·11장)', () => {
    for (const phrase of ['[갈피의 취향]', '비 오는 날', '습한 날', '여행은 즉흥', '사용자에 맞춰 취향을 바꾸지 않는다', '[이해를 보여 주기]']) {
      expect(GALPI_SYSTEM_PROMPT).toContain(phrase);
    }
  });

  it('반응만·맺기일 때는 질문 없이 끝낸다고 알린다 (에이전트 설계 2장)', () => {
    expect(GALPI_SYSTEM_PROMPT).toContain('[이번 수]가 반응만이거나 맺기면 질문 없이 끝낸다');
  });

  it('결제는 구독 이야기 수일 때만, 더 좋은 사람을 말하지 않는다 (에이전트 설계 12장)', () => {
    expect(GALPI_SYSTEM_PROMPT).not.toContain('결제를 권하지 않는다');
    expect(GALPI_SYSTEM_PROMPT).toContain('구독 이야기일 때만');
  });

  it('답 형식에 선택지와 새 신호를 담는다', () => {
    for (const key of ['"choice"', '"opened"', '"newFact"', '"closingWords"', '"wantsMore"', '"topicDone"', '"schedules"']) {
      expect(GALPI_SYSTEM_PROMPT).toContain(key);
    }
  });

  it('캐시가 걸릴 만큼 길다', () => {
    expect(GALPI_SYSTEM_PROMPT.length).toBeGreaterThan(2000);
  });
});

describe('이번 수 지시 (에이전트 설계 13.2)', () => {
  const context = (over: Partial<ReplyPromptInput>) => String(buildReplyMessages(input(over))[1].content);

  it('고정 프롬프트는 이번 수가 달라도 같다', () => {
    expect(buildReplyMessages(input({ turn: turn({ move: 'react' }) }))[0]).toEqual(buildReplyMessages(input())[0]);
  });

  it('이번 수 지시는 하나만 들어간다', () => {
    const text = context({ turn: turn({ move: 'react' }) });
    expect(text).toContain(`[이번 수] ${MOVE_INSTRUCTIONS.react}`);
    for (const move of ['follow', 'shift', 'choice', 'close', 'pitch'] as const) expect(text).not.toContain(MOVE_INSTRUCTIONS[move]);
  });

  it('늦게 답할 때는 바쁜 이유와 마지막 말을 짚으라는 지시가 들어간다', () => {
    const text = context({ turn: turn({ busyReason: '태엽 손보기' }) });
    expect(text).toContain('태엽 손보기');
    expect(text).toContain('마지막에 한 말');
    expect(context({ turn: turn() })).not.toContain('[늦은 답]');
  });

  it('첫날 맺기와 횟수 맺기는 필요할 때만 알린다', () => {
    expect(context({ turn: turn({ move: 'close', firstDayClose: true }) })).toContain('지금까지 이렇게 보여요');
    expect(context({ turn: turn({ move: 'close', limitClose: true }) })).toContain('[오늘은 여기까지]');
    expect(context({ turn: turn({ move: 'close' }) })).not.toContain('[오늘은 여기까지]');
  });

  it('일정을 날짜로 옮길 수 있게 오늘 날짜를 알린다', () => {
    expect(context({ turn: turn() })).toContain('[오늘] 2026-12-13');
  });

  it('먼저 말 걸기(turn null)에는 수 지시가 없다', () => {
    expect(context({ turn: null })).not.toContain('[이번 수]');
  });
});

describe('사용자별 프롬프트', () => {
  it('맨 앞은 모든 사용자에게 같은 고정 프롬프트 — 캐시가 걸린다', () => {
    const a = buildReplyMessages(input());
    const b = buildReplyMessages(input({ speechLevel: 'casual', known: true }));
    expect(a[0]).toEqual({ role: 'system', content: GALPI_SYSTEM_PROMPT });
    expect(b[0].content).toBe(a[0].content);
    expect(a[1].role).toBe('system');
  });

  it('대화 기록은 갈피=assistant, 사용자=user 로 뒤에 붙는다', () => {
    const messages = buildReplyMessages(input({ history: [{ sender: 'galpi', text: '안녕하세요' }, { sender: 'user', text: '안녕' }] }));
    expect(messages.slice(2)).toEqual([
      { role: 'assistant', content: '안녕하세요' },
      { role: 'user', content: '안녕' },
    ]);
  });

  it('말을 놓았으면 전부 반말이라고 알린다', () => {
    expect(buildReplyMessages(input({ speechLevel: 'casual' }))[1].content).toContain('전부 반말');
    expect(buildReplyMessages(input())[1].content).toContain('반존대');
  });

  it('서고·빈칸·모르는 실용 정보를 적고, 물을 수 있는 조건 정보는 적지 않는다 — 서버가 묻는다', () => {
    const pages = emptyPages();
    pages.now = ['퇴근 뒤에는 혼자 걷는다'];
    pages.next_topics = ['금요일에 발표가 있다'];
    const context = buildReplyMessages(input({ pages, gaps: ['people'], askableConditions: ['company'] }))[1].content;
    expect(context).toContain('요즘의 나: 퇴근 뒤에는 혼자 걷는다');
    expect(context).toContain('다음에 꺼낼 것: 금요일에 발표가 있다');
    expect(context).toContain('[빈칸] 사람들');
    expect(context).toContain('[아직 모르는 실용 정보] smoking, marriage_intent, children_intent');
    expect(context).not.toContain('company');
  });

  it('민감한 이야기 직후와 건너뛰기를 알린다', () => {
    const context = buildReplyMessages(input({ flags: { sensitiveJustNow: true, skipped: true } }))[1].content;
    expect(context).toContain('이번에는 질문하지 않는다');
    expect(context).toContain('이유를 묻지 말고');
  });
});

describe('실제 GPT-6 Luna 평가로 다듬은 지시 (12-13)', () => {
  it('따라 묻기·옮기기는 앞에서 물었는데 답이 없던 질문을 다시 묻지 않는다', () => {
    for (const move of ['follow', 'shift'] as const) expect(MOVE_INSTRUCTIONS[move]).toContain('이미 물었는데 답하지 않은 질문은 다시 묻지 않는다');
  });

  it('선택지 수는 choice 를 비워 두지 않는다', () => {
    expect(MOVE_INSTRUCTIONS.choice).toContain('choice 를 비워 두지 않는다');
  });

  it('반응만·맺기는 물음표로 끝내지 않는다', () => {
    for (const move of ['react', 'close'] as const) expect(MOVE_INSTRUCTIONS[move]).toContain('물음표를 쓰지 않는다');
  });

  it('조건 정보 허락은 갈피가 직접 묻지 않는다 — 서버가 묻는다', () => {
    expect(GALPI_SYSTEM_PROMPT).toContain('갈피는 그 허락을 직접 묻지 않는다');
    expect(GALPI_SYSTEM_PROMPT).not.toContain('"type": "condition_permission"');
  });

  it('리포트는 "당신"이라고 부르지 않고, 비어 있는 장은 말하지 않는다', () => {
    expect(REPORT_SYSTEM_PROMPT).toContain('"당신"이라고 부르지 않는다');
    expect(REPORT_SYSTEM_PROMPT).toContain('비어 있는 장은 언급하지 않는다');
  });
});

describe('갈피가 아는 프로필 (가입 연결 설계 5.4)', () => {
  it('지시에 프로필 줄이 들어가고 종교·정치 성향·이메일은 없다', () => {
    const lines = profileLines({
      smoking: { value: 'no', source: 'self' },
      hobbies: { value: JSON.stringify({ items: ['산책'], note: '빵집' }), source: 'self' },
      activities: { value: JSON.stringify([{ value: '마라톤', visible: false }]), source: 'self' },
      company: { value: null, source: 'galpi' },
      religion: { value: 'buddhist', source: 'self' },
      political_view: { value: '중도', source: 'self' },
      email: { value: 'me@example.com', source: 'self' },
    });
    expect(lines).toEqual(['흡연: 비흡연', '취미: 산책, 빵집', '추가 활동: 마라톤']);
    const context = buildContext(input({ profile: lines }));
    expect(context).toContain('[프로필]\n- 흡연: 비흡연');
    expect(context).not.toMatch(/종교|정치|example\.com/);
  });

  it('프로필이 비면 머리말도 없다', () => {
    expect(buildContext(input())).not.toContain('[프로필]');
  });
});
