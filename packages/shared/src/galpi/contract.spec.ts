import { describe, expect, it } from 'vitest';
import { POLICY } from '../policy';
import {
  AI_ONLY_WIKI_PAGES,
  isConditionFact,
  isPracticalFact,
  isVisibleWikiPage,
  PRACTICAL_FACTS,
  type QuickReplySpec,
  quickReplyOptions,
  VISIBLE_WIKI_PAGES,
  WIKI_PAGE_TITLES,
  WIKI_PAGES,
} from './contract';

describe('서고의 장', () => {
  it('보이는 장과 AI 만 보는 장을 합치면 전부다', () => {
    expect(WIKI_PAGES).toEqual([...VISIBLE_WIKI_PAGES, ...AI_ONLY_WIKI_PAGES]);
    for (const page of WIKI_PAGES) expect(WIKI_PAGE_TITLES[page]).toBeTruthy();
  });

  it('AI 만 보는 장은 보이는 장이 아니다 (스펙 3.3)', () => {
    expect(isVisibleWikiPage('now')).toBe(true);
    expect(isVisibleWikiPage('attraction')).toBe(false);
    expect(isVisibleWikiPage('next_topics')).toBe(false);
  });
});

describe('구조화 칸', () => {
  it('조건 정보와 실용 정보를 구분한다', () => {
    expect(isConditionFact('company')).toBe(true);
    expect(isConditionFact('smoking')).toBe(false);
    expect(isPracticalFact('marriage_intent')).toBe(true);
  });

  it('알게 됨에 필요한 실용 정보는 실용 정보 목록 안에 있다', () => {
    for (const fact of POLICY.galpi.known.requiredPracticalFacts) {
      expect((PRACTICAL_FACTS as readonly string[]).includes(fact)).toBe(true);
    }
  });
});

describe('버튼', () => {
  it('조건 허락은 두 개, 말 놓기는 두 개', () => {
    expect(quickReplyOptions({ type: 'condition_permission', fact: 'company' }).map((o) => o.key)).toEqual(['allow', 'deny']);
    expect(quickReplyOptions({ type: 'speech_level' }).map((o) => o.key)).toEqual(['casual', 'keep']);
  });

  it('만날 지역 확인은 확인 버튼 하나, 준비 끝은 버튼이 없다 (소개 준비 연결 설계)', () => {
    expect(quickReplyOptions({ type: 'meeting_area' })).toEqual([{ key: 'confirm', label: '이 지역이 좋아요' }]);
    expect(quickReplyOptions({ type: 'intro_ready' })).toEqual([]);
  });

  it('같이 다듬기는 괜찮아요가 먼저, 기다림은 버튼이 없다 (무시·노쇼·기다림 설계 6장)', () => {
    expect(quickReplyOptions({ type: 'pass_help' })).toEqual([{ key: 'no', label: '괜찮아요' }, { key: 'yes', label: '같이 볼래요' }]);
    expect(quickReplyOptions({ type: 'waiting_note' })).toEqual([]);
  });

  it('실용 정보는 칸마다 선택지가 다르다', () => {
    expect(quickReplyOptions({ type: 'practical', fact: 'smoking' }).map((o) => o.key)).toEqual(['no', 'sometimes', 'yes']);
    expect(quickReplyOptions({ type: 'practical', fact: 'children_intent' })).toHaveLength(3);
  });

  it('선택지는 고를 것 뒤에 늘 "직접 말할래요"를 붙인다', () => {
    const options = quickReplyOptions({ type: 'choice', options: [{ key: 'c1', label: '누워 있기' }, { key: 'c2', label: '나가기' }] });
    expect(options.map((o) => o.key)).toEqual(['c1', 'c2', 'own']);
    expect(options.at(-1)?.label).toBe('직접 말할래요');
  });

  it('고를 것이 없는 선택지 버튼은 "직접 말할래요"만 남는다', () => {
    expect(quickReplyOptions({ type: 'choice' }).map((o) => o.key)).toEqual(['own']);
  });

  it('구독 이야기 버튼은 나중에·한동안 묻지 마 두 개다', () => {
    expect(quickReplyOptions({ type: 'membership_pitch' }).map((o) => o.key)).toEqual(['later', 'mute']);
  });

  it('칸이 없거나 맞지 않는 실용 정보 버튼은 선택지가 없다', () => {
    expect(quickReplyOptions({ type: 'practical' })).toEqual([]);
    expect(quickReplyOptions({ type: 'practical', fact: 'company' })).toEqual([]);
  });

  it('돌려준 선택지를 바꿔도 다음 호출에는 영향이 없다', () => {
    const specs: QuickReplySpec[] = [
      { type: 'condition_permission', fact: 'company' },
      { type: 'speech_level' },
      ...PRACTICAL_FACTS.map((fact): QuickReplySpec => ({ type: 'practical', fact })),
    ];
    for (const spec of specs) {
      const before = JSON.parse(JSON.stringify(quickReplyOptions(spec)));
      const returned = quickReplyOptions(spec);
      returned[0].label = '바꿔 버렸다';
      returned.pop();
      expect(quickReplyOptions(spec)).toEqual(before);
    }
  });
});

describe('정책 숫자', () => {
  it('조용한 시간은 21시부터 8시 전까지', () => {
    expect(POLICY.galpi.quietHours).toEqual({ startHour: 21, endHour: 8 });
  });

  it('기본 시각은 조용한 시간 밖이다', () => {
    const { startHour, endHour } = POLICY.galpi.quietHours;
    expect(POLICY.galpi.defaultProactiveHour).toBeGreaterThanOrEqual(endHour);
    expect(POLICY.galpi.defaultProactiveHour).toBeLessThan(startHour);
  });
});
