import { WIKI_PAGES } from '@prologue/shared';
import { describe, expect, it } from 'vitest';
import { loadReplyInput } from './reply-llm';
import type { WikiSnapshot } from './wiki/wiki.service';

const snapshot = (facts: WikiSnapshot['facts']): WikiSnapshot => ({
  pages: Object.fromEntries(WIKI_PAGES.map((p) => [p, []])) as unknown as WikiSnapshot['pages'],
  facts,
});
const load = (facts: WikiSnapshot['facts'], displayName: string | null = null) =>
  loadReplyInput(
    { prisma: { galpiMessage: { findMany: async () => [] } } as never, wiki: { snapshot: async () => snapshot(facts) } },
    'u1', { speechLevel: 'mixed', knownAt: null }, displayName, { sensitiveJustNow: false, skipped: false },
  );

describe('갈피 답 재료 — 프로필 (가입 연결 설계 5.4)', () => {
  it('프로필로 채운 흡연은 빠진 실용 정보에 없다', async () => {
    const { input } = await load({ smoking: { value: 'no', letterAllowed: null, source: 'self' } });
    expect(input.missingPractical).toEqual(['marriage_intent', 'children_intent']);
    expect(input.profile).toEqual(['흡연: 비흡연']);
  });

  it('프로필 줄도 가명처리한다 — 소개글에 적은 이름은 자리표시자로', async () => {
    const { input } = await load({ self_introduction: { value: '지은이에요. 걷는 걸 좋아해요', letterAllowed: null, source: 'self' } }, '지은');
    expect(input.profile.join('\n')).not.toContain('지은');
  });

  it('종교와 이메일은 갈피 재료에 없다', async () => {
    const { input } = await load({
      religion: { value: 'buddhist', letterAllowed: false, source: 'self' },
      email: { value: 'me@example.com', letterAllowed: null, source: 'self' },
    });
    expect(input.profile).toEqual([]);
  });
});
