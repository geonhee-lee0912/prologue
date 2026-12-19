import { describe, expect, it } from 'vitest';
import { chooseMove, isSharing, type MoveInput, movesAsks } from './move';

const quiet = { opened: false, newFact: false, closingWords: false, wantsMore: false, topicDone: false };

/** 알게 된 뒤, 보통 길이의 답, 아무 신호 없음 */
function input(over: Partial<MoveInput> = {}): MoveInput {
  return {
    phase: 'known',
    batchChars: 40,
    choiceAnswer: false,
    skipped: false,
    signals: quiet,
    shortAnswerStreak: 0,
    followUpCount: 0,
    galpiQuestionStreak: 0,
    turnsSinceChoice: 5,
    lateNight: false,
    sensitiveJustNow: false,
    firstDayCloseDue: false,
    limitClose: false,
    pitchDue: false,
    ...over,
  };
}

const short = { batchChars: 4, shortAnswerStreak: 1 };

describe('이번 수 고르기 (에이전트 설계 4.2)', () => {
  it('민감한 이야기 직후에는 이야기 중이어도 반응만 한다', () => {
    expect(chooseMove(input({ sensitiveJustNow: true, signals: { ...quiet, opened: true } }))).toBe('react');
    expect(chooseMove(input({ sensitiveJustNow: true, phase: 'first_day' }))).toBe('react');
  });

  it('이야기를 털어놓는 중이면 횟수가 다 차도 따라 묻는다', () => {
    expect(chooseMove(input({ signals: { ...quiet, opened: true }, limitClose: true }))).toBe('follow');
    expect(chooseMove(input({ signals: { ...quiet, wantsMore: true }, pitchDue: true, firstDayCloseDue: true, phase: 'first_day' }))).toBe('follow');
  });

  it('횟수가 다 차면 맺는다', () => {
    expect(chooseMove(input({ limitClose: true }))).toBe('close');
  });

  it('다른 얘기 할래요는 옮긴다', () => {
    expect(chooseMove(input({ skipped: true }))).toBe('shift');
  });

  it('첫날은 따라 묻기가 기본이다', () => {
    expect(chooseMove(input({ phase: 'first_day', ...short }))).toBe('follow');
  });

  it('첫날 같은 화제를 한 번 따라 물었는데 답이 짧으면 선택지로 옮긴다', () => {
    expect(chooseMove(input({ phase: 'first_day', followUpCount: 1, ...short }))).toBe('choice');
  });

  it('선택지를 막 썼으면 선택지 대신 옮긴다', () => {
    expect(chooseMove(input({ phase: 'first_day', followUpCount: 1, turnsSinceChoice: 0, ...short }))).toBe('shift');
  });

  it('첫날 맺을 때가 되면 맺는다', () => {
    expect(chooseMove(input({ phase: 'first_day', firstDayCloseDue: true, ...short }))).toBe('close');
  });

  it('첫날 맺을 때가 됐어도 이번 말이 길면 이야기를 끊지 않고 따라 묻는다 (설계 2장 "이야기 중간을 자르지 않는다")', () => {
    expect(chooseMove(input({ phase: 'first_day', firstDayCloseDue: true }))).toBe('follow');
  });

  it('맺는 말에는 질문 없이 반응만 한다', () => {
    expect(chooseMove(input({ signals: { ...quiet, closingWords: true } }))).toBe('react');
  });

  it('갈피가 세 번 연달아 물었으면 반응만 한다', () => {
    expect(chooseMove(input({ galpiQuestionStreak: 3 }))).toBe('react');
    expect(chooseMove(input({ galpiQuestionStreak: 2 }))).not.toBe('react');
  });

  it('밤늦은 시간에는 반응만 한다', () => {
    expect(chooseMove(input({ lateNight: true }))).toBe('react');
  });

  it('화제가 마무리되면 맺는다', () => {
    expect(chooseMove(input({ signals: { ...quiet, topicDone: true }, galpiQuestionStreak: 1, ...short }))).toBe('close');
  });

  it('직전 턴에 이미 맺었거나 반응만 했으면(질문 연속 0) 다시 맺지 않고 다른 화제로 옮긴다 — 맺기 두 번 연달아 (실제 평가 12-13)', () => {
    expect(chooseMove(input({ signals: { ...quiet, topicDone: true }, galpiQuestionStreak: 0, ...short }))).toBe('shift');
  });

  it('직전 턴에 화제가 마무리됐어도 이번에 긴 말을 꺼내면 맺지 않고 따라 묻는다 — 신호는 한 턴 늦다 (실제 평가 12-13)', () => {
    expect(chooseMove(input({ signals: { ...quiet, topicDone: true } }))).toBe('follow');
  });

  it('새 사실이 나오면 따라 묻는다', () => {
    expect(chooseMove(input({ signals: { ...quiet, newFact: true }, ...short }))).toBe('follow');
  });

  it('같은 화제는 두 번까지만 따라 묻는다', () => {
    expect(chooseMove(input({ followUpCount: 1 }))).toBe('follow');
    expect(chooseMove(input({ followUpCount: 2 }))).not.toBe('follow');
    expect(chooseMove(input({ followUpCount: 2, signals: { ...quiet, newFact: true } }))).not.toBe('follow');
  });

  it('짧은 답이 두 번 이어지면 선택지', () => {
    expect(chooseMove(input({ batchChars: 3, shortAnswerStreak: 2 }))).toBe('choice');
    expect(chooseMove(input({ batchChars: 3, shortAnswerStreak: 2, turnsSinceChoice: 1 }))).toBe('shift');
  });

  it('선택지로 고른 답은 짧은 답으로 세지 않는다', () => {
    expect(chooseMove(input({ batchChars: 3, choiceAnswer: true }))).toBe('follow');
  });

  it('다른 수가 없을 때만 구독 이야기', () => {
    expect(chooseMove(input({ pitchDue: true, signals: { ...quiet, closingWords: true } }))).toBe('react');
    expect(chooseMove(input({ pitchDue: true, followUpCount: 2 }))).toBe('pitch');
  });

  it('직전 신호가 없으면(처음) 답 길이로 정한다', () => {
    expect(chooseMove(input({ signals: null }))).toBe('follow');
    expect(chooseMove(input({ signals: null, ...short }))).toBe('shift');
  });
});

describe('수의 성질', () => {
  it('털어놓음이나 이어 가고 싶음이면 이야기 중이다', () => {
    expect(isSharing(null)).toBe(false);
    expect(isSharing({ ...quiet, opened: true })).toBe(true);
    expect(isSharing({ ...quiet, wantsMore: true })).toBe(true);
    expect(isSharing({ ...quiet, newFact: true })).toBe(false);
  });

  it('반응만·맺기는 질문으로 끝나지 않는다', () => {
    expect(movesAsks('react')).toBe(false);
    expect(movesAsks('close')).toBe(false);
    for (const move of ['follow', 'shift', 'choice', 'pitch'] as const) expect(movesAsks(move)).toBe(true);
  });
});
