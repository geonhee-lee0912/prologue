import { MockLlmProvider } from '@prologue/shared';
import { describe, expect, it } from 'vitest';
import { judgeMatch, parseMatch, type MatchPerson } from './match-llm';
import { buildMatchMessages } from './match-prompt';

function person(alias: string, over: Partial<MatchPerson> = {}): MatchPerson {
  return {
    alias,
    age: 31,
    area: '서울',
    claims: [
      { id: `${alias}-c1`, page: 'now', text: '요즘 주말마다 한강을 걷는다' },
      { id: `${alias}-c2`, page: 'attraction', text: '말을 끝까지 들어 주는 사람에게 끌린다' },
    ],
    practical: ['흡연: 안 피워요'],
    religion: null,
    ...over,
  };
}

const self = person('기준');
const cands = [person('후보1'), person('후보2')];

function side(over: Record<string, unknown> = {}) {
  return { why: '두 분 다 천천히 걷는 주말을 좋아해요.', offPreference: null, grounds: ['기준-1', '후보1-1'], stories: ['주말마다 한강을 걸어요.'], ...over };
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
    const llm = new MockLlmProvider({ responses: [answer({ forSelf: side({ stories: ['하나', '둘', '셋'] }) })] });
    const pick = await judgeMatch(llm, 'u1', self, cands);
    expect(pick).not.toBe('none');
    if (pick === 'none') return;
    expect(pick.alias).toBe('후보1');
    expect(pick.forSelf.groundClaimIds).toEqual(['기준-c1', '후보1-c1']);
    expect(pick.forSelf.stories).toEqual(['하나', '둘']);
    expect(llm.calls[0].purpose).toBe('match');
  });

  it('금지 표현이 있으면 한 번 다시 쓰고 그래도 있으면 보내지 않는다', async () => {
    const bad = answer({ forSelf: side({ why: '운명 같은 두 분이에요.' }) });
    const fixed = new MockLlmProvider({ responses: [bad, answer()] });
    expect(await judgeMatch(fixed, 'u1', self, cands)).not.toBe('none');
    expect(fixed.calls).toHaveLength(2);
    const stuck = new MockLlmProvider({ responses: [bad, bad] });
    expect(await judgeMatch(stuck, 'u1', self, cands)).toBe('none');
  });

  it('점수 숫자를 쓰면 보내지 않는다', async () => {
    const bad = answer({ forCandidate: side({ why: '잘 맞을 확률 87% 예요.' }) });
    expect(await judgeMatch(new MockLlmProvider({ responses: [bad, bad] }), 'u1', self, cands)).toBe('none');
  });

  it('별칭이 글에 새면 다시 쓴다', async () => {
    const bad = answer({ forSelf: side({ why: '후보1 님과 잘 맞아요.' }) });
    const llm = new MockLlmProvider({ responses: [bad, answer()] });
    expect(await judgeMatch(llm, 'u1', self, cands)).not.toBe('none');
    expect(llm.calls).toHaveLength(2);
  });

  it('제안 이야기에 민감정보가 있으면 다시 쓴다', async () => {
    const bad = answer({ forSelf: side({ stories: ['매주 교회에 다녀요.'] }) });
    const llm = new MockLlmProvider({ responses: [bad, bad] });
    expect(await judgeMatch(llm, 'u1', self, cands)).toBe('none');
    expect(llm.calls).toHaveLength(2);
  });

  it('형식이 끝내 어긋나면 보내지 않는다', async () => {
    expect(await judgeMatch(new MockLlmProvider({ responses: ['x', 'y'] }), 'u1', self, cands)).toBe('none');
  });
});

describe('buildMatchMessages', () => {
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
