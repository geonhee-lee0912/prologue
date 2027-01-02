import { GALPI_COPY } from '@prologue/shared';
import { describe, expect, it } from 'vitest';
import { answerQuickReplyLocally, markQuickReply, openQuickReply, openServerAreaCard, shownQuickReply, skipOffered } from './galpi-quick-reply';
import type { GalpiMessage } from './types';

const at = '2026-12-19T10:00:00.000Z';
const ask = (quickReply?: Extract<GalpiMessage, { kind: 'text' }>['quickReply']): GalpiMessage =>
  ({ id: 'q1', kind: 'text', from: 'galpi', text: '쉬는 날엔 주로 어때요?', at, quickReply });
const choice = { type: 'choice' as const, answeredKey: null, options: [
  { key: 'c1', label: '누워 있어요' }, { key: 'c2', label: '나가요' }, { key: 'own', label: GALPI_COPY.choiceOwn },
] };
let n = 0;
const ctx = { now: new Date('2026-12-19T10:01:00.000Z'), newId: () => `local-${++n}` };

describe('갈피가 건넨 버튼에 답하기 (앱 안의 예시)', () => {
  it('선택지를 고르면 버튼은 답한 것으로 닫히고 고른 말이 내 말로 들어간다', () => {
    const next = answerQuickReplyLocally([ask(choice)], 'q1', 'c2', ctx);
    expect(next[0]).toMatchObject({ quickReply: { answeredKey: 'c2' } });
    expect(next.slice(1)).toMatchObject([{ kind: 'text', from: 'me', text: '나가요' }]);
  });

  it('"직접 말할래요"는 버튼만 닫는다 — 말은 입력창에서 한다', () => {
    const next = answerQuickReplyLocally([ask(choice)], 'q1', 'own', ctx);
    expect(next).toHaveLength(1);
    expect(next[0]).toMatchObject({ quickReply: { answeredKey: 'own' } });
  });

  it('조건 정보 허락·실용 정보·말 놓기는 내 답 뒤에 갈피가 정해진 말로 받는다', () => {
    const condition = { type: 'condition_permission' as const, fact: 'company' as const, answeredKey: null,
      options: [{ key: 'allow', label: '적어도 돼요' }, { key: 'deny', label: '서고에만 둘게요' }] };
    expect(answerQuickReplyLocally([ask(condition)], 'q1', 'deny', ctx).slice(1).map(m => m.kind === 'text' && m.text))
      .toEqual(['서고에만 둘게요', GALPI_COPY.conditionAck.deny]);
    const speech = { type: 'speech_level' as const, answeredKey: null,
      options: [{ key: 'casual', label: '좋아, 편하게 하자' }, { key: 'keep', label: '지금이 좋아요' }] };
    expect(answerQuickReplyLocally([ask(speech)], 'q1', 'casual', ctx).at(-1)).toMatchObject({ from: 'galpi', text: GALPI_COPY.speechAck.casual });
  });

  it('구독 이야기의 나중에·한동안 묻지 마는 말을 남기지 않는다', () => {
    const pitch = { type: 'membership_pitch' as const, answeredKey: null, options: [{ key: 'later', label: '나중에' }, { key: 'mute', label: '한동안 묻지 마' }] };
    expect(answerQuickReplyLocally([ask(pitch)], 'q1', 'mute', ctx)).toEqual([{ ...ask(pitch), quickReply: { ...pitch, answeredKey: 'mute' } }]);
  });

  it('이미 답했거나 없는 버튼이면 그대로 둔다', () => {
    const done = [ask({ ...choice, answeredKey: 'c1' })];
    expect(answerQuickReplyLocally(done, 'q1', 'c2', ctx)).toBe(done);
    expect(answerQuickReplyLocally(done, 'nope', 'c2', ctx)).toBe(done);
    const fresh = [ask(choice)];
    expect(answerQuickReplyLocally(fresh, 'q1', 'zzz', ctx)).toBe(fresh);
  });
});

describe('버튼과 건너뛰기를 보일 때', () => {
  it('답하지 않은 버튼만 연다', () => {
    expect(openQuickReply(ask(choice))).toBe(choice);
    expect(openQuickReply(ask({ ...choice, answeredKey: 'c1' }))).toBeUndefined();
    expect(openQuickReply(ask())).toBeUndefined();
  });

  it('버튼 대신 내가 한 마디라도 하면 그 카드는 닫는다 — 갈피가 이어 말하는 것만으로는 닫지 않는다 (운영자 12-19)', () => {
    const mine: GalpiMessage = { id: 'm1', kind: 'text', from: 'me', text: '주말엔 카페 가', at };
    const next: GalpiMessage = { id: 'g2', kind: 'text', from: 'galpi', text: '오늘은 어땠어요?', at };
    expect(shownQuickReply([ask(choice)], 0)).toBe(choice);
    expect(shownQuickReply([ask(choice), next], 0)).toBe(choice);
    expect(shownQuickReply([ask(choice), mine], 0)).toBeUndefined();
    expect(shownQuickReply([ask(choice), next, mine], 0)).toBeUndefined();
  });

  it('"다른 얘기 할래요"는 마지막 말이 버튼 없는 갈피의 말이고, 갈피가 쓰는 중이 아니고, 입력이 열려 있고, 내가 한 번이라도 말한 뒤에만', () => {
    const mine: GalpiMessage = { id: 'm1', kind: 'text', from: 'me', text: '네', at };
    expect(skipOffered([mine, ask()], { writing: false, input: 'free' })).toBe(true);
    expect(skipOffered([ask()], { writing: false, input: 'free' })).toBe(false);
    expect(skipOffered([mine, ask(choice)], { writing: false, input: 'free' })).toBe(false);
    expect(skipOffered([ask(), mine], { writing: false, input: 'free' })).toBe(false);
    expect(skipOffered([mine, ask()], { writing: true, input: 'free' })).toBe(false);
    expect(skipOffered([mine, ask()], { writing: false, input: 'closed' })).toBe(false);
    expect(skipOffered([], { writing: false, input: 'free' })).toBe(false);
  });
});

describe('서버에 이어진 때 버튼 닫고 열기', () => {
  it('보내는 동안 버튼을 닫아 두 번 누르지 않게 하고, 실패하면 다시 연다', () => {
    const closed = markQuickReply([ask(choice)], 'q1', 'c1');
    expect(closed).toHaveLength(1);
    expect(openQuickReply(closed[0])).toBeUndefined();
    const reopened = markQuickReply(closed, 'q1', null);
    expect(openQuickReply(reopened[0])).toMatchObject({ answeredKey: null });
  });

  it('없는 말이나 버튼 없는 말은 그대로 둔다', () => {
    const plain = [ask()];
    expect(markQuickReply(plain, 'q1', 'c1')).toBe(plain);
    expect(markQuickReply(plain, 'none', 'c1')).toBe(plain);
  });
});

describe('만날 지역 확인 카드 (소개 준비 연결 설계)', () => {
  const area = (answeredKey: string | null): GalpiMessage => ({ id: 'a1', kind: 'text', from: 'galpi', text: '지역을 골라 주세요', at: '2026-12-20T00:00:00.000Z',
    quickReply: { type: 'meeting_area', options: [{ key: 'confirm', label: '이 지역이 좋아요' }], answeredKey } });
  const mine: GalpiMessage = { id: 'm1', kind: 'text', from: 'me', text: '다른 얘기', at: '2026-12-20T00:01:00.000Z' };

  it('만난 다음 날 참석 질문은 그 뒤에 말해도 답 기한 전이면 보이고, 기한이 지나면 안 보인다 (약속과 만남 설계 5장)', () => {
    const attend = { type: 'meeting_attendance' as const, options: [{ key: 'met', label: '만났어요' }], answeredKey: null, until: '2026-12-21T15:00:00.000Z' };
    const asked: GalpiMessage = { id: 'a1', kind: 'text', from: 'galpi', text: '어제 잘 만나셨어요?', at: '2026-12-20T01:00:00.000Z', quickReply: attend };
    const mine: GalpiMessage = { id: 'm1', kind: 'text', from: 'me', text: '네 잘 다녀왔어요', at: '2026-12-20T02:00:00.000Z' };
    expect(shownQuickReply([asked, mine], 0, new Date('2026-12-21T14:59:00.000Z'))).toBe(attend);
    expect(shownQuickReply([asked], 0, new Date('2026-12-21T15:00:01.000Z'))).toBeUndefined();
  });

  it('지역 확인과 준비 끝은 일반 버튼으로 그리지 않는다', () => {
    expect(shownQuickReply([area(null)], 0)).toBeUndefined();
    const ready: GalpiMessage = { id: 'r1', kind: 'text', from: 'galpi', text: '준비 끝', at: '2026-12-20T00:02:00.000Z', quickReply: { type: 'intro_ready', options: [], answeredKey: null } };
    expect(shownQuickReply([ready], 0)).toBeUndefined();
  });

  it('답하지 않은 지역 카드는 내가 다른 말을 해도 열려 있다', () => {
    expect(openServerAreaCard([area(null), mine])?.id).toBe('a1');
    expect(openServerAreaCard([area('confirm'), mine])).toBeUndefined();
  });
});

describe('카드로 그리는 서버의 말 (무시·노쇼·기다림 설계 6·9장)', () => {
  const card = (type: 'pass_help' | 'waiting_note'): GalpiMessage => ({ id: type, kind: 'text', from: 'galpi', at: '2026-12-22T01:00:00.000Z', text: '글',
    quickReply: { type, options: [], answeredKey: null } });
  it('같이 다듬기와 기다림은 일반 버튼으로 그리지 않는다', () => {
    expect(shownQuickReply([card('pass_help')], 0)).toBeUndefined();
    expect(shownQuickReply([card('waiting_note')], 0)).toBeUndefined();
  });
});
