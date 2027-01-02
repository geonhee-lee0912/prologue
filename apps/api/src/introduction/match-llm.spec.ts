import { type LlmProvider, MockLlmProvider } from '@prologue/shared';
import { describe, expect, it } from 'vitest';
import { judgeMatch, parseMatch, type MatchPerson } from './match-llm';
import { buildMatchMessages, MATCH_SYSTEM_PROMPT } from './match-prompt';

function person(alias: string, over: Partial<MatchPerson> = {}): MatchPerson {
  return {
    alias,
    age: 31,
    area: '서울',
    claims: [
      { id: `${alias}-c1`, page: 'now', text: '요즘 주말마다 한강을 걷는다' },
      { id: `${alias}-c2`, page: 'attraction', text: '말을 끝까지 들어 주는 사람에게 끌린다' },
      { id: `${alias}-c3`, page: 'people', text: '[이름]은 언니와 가깝다', story: '지은은 언니와 가깝다' },
      { id: `${alias}-c4`, page: 'relationship', text: '천천히 알아 가는 관계를 바란다' },
    ],
    practical: ['흡연: 안 피워요'],
    religion: null,
    ...over,
  };
}

const self = person('기준');
const cands = [person('후보1'), person('후보2')];

function side(over: Record<string, unknown> = {}) {
  return { why: '두 분 다 천천히 걷는 주말을 좋아해요.', offPreference: null, grounds: ['기준-1', '후보1-1'], stories: [], ...over };
}

function answer(over: Record<string, unknown> = {}) {
  return JSON.stringify({ pick: '후보1', forSelf: side(), forCandidate: side(), ...over });
}

describe('parseMatch', () => {
  it('후보 목록의 별칭만 받는다', () => {
    expect(parseMatch(answer({ pick: '후보9' }), ['후보1', '후보2'])).toBeNull();
    expect(parseMatch(answer(), ['후보1', '후보2'])).toMatchObject({ alias: '후보1' });
  });

  it('보내지 않음을 읽는다', () => {
    expect(parseMatch(JSON.stringify({ pick: null }), ['후보1'])).toBe('none');
  });

  it('형식이 어긋나면 null', () => {
    expect(parseMatch('그냥 글', ['후보1'])).toBeNull();
    expect(parseMatch(answer({ forSelf: { why: '' } }), ['후보1'])).toBeNull();
  });
});

describe('judgeMatch', () => {
  it('고른 쪽의 근거 번호를 서고 문장 ID 로 바꾸고 이야기는 1~2개로 자른다', async () => {
    const llm = new MockLlmProvider({ responses: [answer({ forSelf: side({ stories: ['기준-1', '기준-3', '기준-4'] }) })] });
    const pick = await judgeMatch(llm, 'u1', self, cands);
    expect(pick).not.toBe('none');
    if (pick === 'none') return;
    expect(pick.alias).toBe('후보1');
    expect(pick.forSelf.groundClaimIds).toEqual(['기준-c1', '후보1-c1']);
    expect(pick.forSelf.stories).toEqual(['요즘 주말마다 한강을 걷는다', '지은은 언니와 가깝다']);
    expect(llm.calls[0].purpose).toBe('match');
  });

  it('이야기는 받는 사람 자신의 보이는 장 기록 번호로만 — 서버가 그 문장을 넣고, 아닌 번호와 지어낸 글은 버린다', async () => {
    const llm = new MockLlmProvider({ responses: [answer({
      forSelf: side({ stories: ['기준-2', '후보1-1', '내가 지어낸 이야기', '기준-9'] }),
      forCandidate: side({ stories: ['후보1-4', '기준-1', '후보2-1'] }),
    })] });
    const pick = await judgeMatch(llm, 'u1', self, cands);
    if (pick === 'none') throw new Error('none');
    // 기준-2 는 AI 만 보는 장, 후보1-1 은 남의 기록 — 빠진다
    expect(pick.forSelf.stories).toEqual([]);
    expect(pick.forCandidate.stories).toEqual(['천천히 알아 가는 관계를 바란다']);
  });

  it('보통 말 "기준"은 별칭이 아니다 — 다시 쓰게 하지 않는다', async () => {
    const llm = new MockLlmProvider({ responses: [answer({ forSelf: side({ why: '두 분 다 사람을 보는 기준이 비슷해요.' }) })] });
    expect(await judgeMatch(llm, 'u1', self, cands)).not.toBe('none');
    expect(llm.calls).toHaveLength(1);
  });

  it('별칭 번호(기준-1)가 글에 새면 다시 쓴다', async () => {
    const bad = answer({ forSelf: side({ why: '기준-1 기록을 보면 잘 맞아요.' }) });
    const llm = new MockLlmProvider({ responses: [bad, answer()] });
    expect(await judgeMatch(llm, 'u1', self, cands)).not.toBe('none');
    expect(llm.calls).toHaveLength(2);
  });

  it('금지 표현이 있으면 한 번 다시 쓰고 그래도 있으면 보내지 않는다', async () => {
    const bad = answer({ forSelf: side({ why: '운명 같은 두 분이에요.' }) });
    const fixed = new MockLlmProvider({ responses: [bad, answer()] });
    expect(await judgeMatch(fixed, 'u1', self, cands)).not.toBe('none');
    expect(fixed.calls).toHaveLength(2);
    const stuck = new MockLlmProvider({ responses: [bad, bad] });
    expect(await judgeMatch(stuck, 'u1', self, cands)).toBe('failed');
  });

  it('점수 숫자를 쓰면 보내지 않는다', async () => {
    const bad = answer({ forCandidate: side({ why: '잘 맞을 확률 87% 예요.' }) });
    expect(await judgeMatch(new MockLlmProvider({ responses: [bad, bad] }), 'u1', self, cands)).toBe('failed');
  });

  it('별칭이 글에 새면 다시 쓴다', async () => {
    const bad = answer({ forSelf: side({ why: '후보1 님과 잘 맞아요.' }) });
    const llm = new MockLlmProvider({ responses: [bad, answer()] });
    expect(await judgeMatch(llm, 'u1', self, cands)).not.toBe('none');
    expect(llm.calls).toHaveLength(2);
  });

  it('민감정보가 든 기록은 이야기로 제안하지 않는다', async () => {
    const religious = person('기준', { claims: [{ id: 'r', page: 'now', text: '매주 교회에 다닌다' }] });
    const llm = new MockLlmProvider({ responses: [answer({ forSelf: side({ stories: ['기준-1'] }) })] });
    const pick = await judgeMatch(llm, 'u1', religious, cands);
    if (pick === 'none') throw new Error('none');
    expect(pick.forSelf.stories).toEqual([]);
  });

  it('이유 글에 민감정보가 있으면 다시 쓴다', async () => {
    const bad = answer({ forSelf: side({ why: '두 분 다 매주 교회에 다녀요.' }) });
    const llm = new MockLlmProvider({ responses: [bad, bad] });
    expect(await judgeMatch(llm, 'u1', self, cands)).toBe('failed');
    expect(llm.calls).toHaveLength(2);
  });

  it('형식이 끝내 어긋나면 보내지 않는다 — 고르지 않음(none)이 아니라 실패(failed)', async () => {
    expect(await judgeMatch(new MockLlmProvider({ responses: ['x', 'y'] }), 'u1', self, cands)).toBe('failed');
  });

  it('부르기가 실패하면 실패(failed) — 고르지 않음과 섞지 않는다', async () => {
    const down = { complete: async () => { throw new Error('down'); } } as unknown as LlmProvider;
    expect(await judgeMatch(down, 'u1', self, cands)).toBe('failed');
  });
});

describe('오래 기다린 사람 (무시·노쇼·기다림 설계 6.3)', () => {
  it('표시가 없으면 지시문이 지금과 같고, 있으면 고정 지시문 뒤에 규칙이 한 번 붙는다', () => {
    expect(buildMatchMessages(self, cands).map((m) => m.role)).toEqual(['system', 'user']);
    const messages = buildMatchMessages(self, [{ ...cands[0], longWait: true }, cands[1]]);
    expect(messages.map((m) => m.role)).toEqual(['system', 'system', 'user']);
    expect(messages[0].content).toBe(MATCH_SYSTEM_PROMPT);
    expect(messages[1].content).toContain('한 가지만');
    expect(messages[2].content).toContain('[후보1] 나이 31 · 생활권 서울 · 오래 기다림');
    expect(messages[2].content.match(/오래 기다림/g)).toHaveLength(1);
  });

  it('기다림이 길었다는 말이 글에 새면 다시 쓴다', async () => {
    const leaked = answer({ forSelf: side({ why: '이 분은 오래 기다린 분이에요.' }) });
    const llm = new MockLlmProvider({ responses: [leaked, answer()] });
    expect(await judgeMatch(llm, 'u1', self, [{ ...cands[0], longWait: true }, cands[1]])).toMatchObject({ alias: '후보1' });
    expect(llm.calls).toHaveLength(2);
    // 표시한 사람이 없으면 새는 말이 아니라 보통 문장이다
    const plain = new MockLlmProvider({ responses: [answer({ forSelf: side({ why: '답장을 오래 기다리지 않게 해 주는 분이에요.' }) })] });
    expect(await judgeMatch(plain, 'u1', self, cands)).toMatchObject({ alias: '후보1' });
  });
});

describe('buildMatchMessages', () => {
  it('조건(학교·회사·소득·주거)은 글에 쓰지 않고, 이야기는 기록 번호로 답하라고 한다', () => {
    expect(MATCH_SYSTEM_PROMPT).toContain('학교·회사·직급·소득·주거 같은 조건은 글에 쓰지 않는다');
    expect(MATCH_SYSTEM_PROMPT).toContain('stories: 받는 사람 자신의 기록 번호');
  });

  it('이야기용 원문은 갈피에게 보내지 않는다', () => {
    const all = buildMatchMessages(self, cands).map((m) => m.content).join('\n');
    expect(all).not.toContain('지은');
  });

  it('프롬프트에는 별칭만 있고 이름·연락처가 없다 — 고정 지시문이 맨 앞', () => {
    const messages = buildMatchMessages(self, cands);
    expect(messages[0].role).toBe('system');
    expect(messages[0].content).not.toContain('기준-1');
    const all = messages.map((m) => m.content).join('\n');
    expect(all).toContain('[기준-1] 요즘 주말마다 한강을 걷는다');
    expect(all).toContain('후보2');
    expect(all).not.toMatch(/01[016789]-?\d{3,4}-?\d{4}/);
  });

  it('서고 문장에 섞인 연락처는 지워서 보낸다', () => {
    const leaky = person('후보1', { claims: [{ id: 'x', page: 'now', text: '연락은 010-1234-5678 로' }] });
    const all = buildMatchMessages(self, [leaky]).map((m) => m.content).join('\n');
    expect(all).not.toContain('010-1234-5678');
  });

  it('종교는 넘겨받은 값이 있을 때만 들어간다', () => {
    expect(buildMatchMessages(self, cands).map((m) => m.content).join('\n')).not.toContain('종교:');
    const withReligion = buildMatchMessages(person('기준', { religion: '천주교' }), cands).map((m) => m.content).join('\n');
    expect(withReligion).toContain('종교: 천주교');
  });
});
