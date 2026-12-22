import { describe, expect, it } from 'vitest';
import {
  caseStage, effectiveDays, hasOpenLetter, ignoredAt, kstDayKey, lastHardMoment, lastReceivedAt, type LetterFact, longWaitSince, nextKstMonday, noShowTrigger,
  type NoShowStory, noticeHour, passStreak, type SafetyMarks, slowedNow, slowRanges, undelivered,
} from './conduct-rules';

/** 한국 시각 2026-12-(day) h시 — 21일이 월요일 */
const kst = (day: number, h = 0, m = 0) => new Date(Date.UTC(2026, 11, day, h - 9, m));
const HOUR = 3_600_000;
const DAY = 24 * HOUR;
const later = (at: Date, ms: number) => new Date(at.getTime() + ms);
const none: SafetyMarks = { reports: [], blocks: [] };
const empty = { sharedAt: null, answer: null, answeredAt: null };

let n = 0;
/** 기본은 답 없이 닫힌 편지 — 12-01 12시에 보내 72시간 뒤 닫힘 */
function letter(over: Partial<LetterFact> = {}): LetterFact {
  const sentAt = over.sentAt ?? kst(1, 12);
  const expiresAt = later(sentAt, 72 * HOUR);
  n += 1;
  return {
    partnerId: `p${n}`, status: 'expired', closedReason: 'expired', sentAt, expiresAt, closedAt: expiresAt,
    firstMessageBy: null, outcome: null, outcomeAt: null, endedAt: null, endReason: null, endedBy: null, partnerGoneAt: null, mine: empty, theirs: empty, ...over,
  };
}
const shared = { ...empty, sharedAt: kst(1, 13) };
/** 상대는 수락했는데 내가 답하지 않은 편지 */
const ignoredLetter = (sentAt: Date, over: Partial<LetterFact> = {}) =>
  letter({ sentAt, mine: { ...empty, sharedAt: later(sentAt, HOUR) }, theirs: { sharedAt: later(sentAt, HOUR), answer: 'accept', answeredAt: later(sentAt, 2 * HOUR) }, ...over });
const connected = (over: Partial<LetterFact> = {}) =>
  letter({ status: 'connected', closedReason: null, closedAt: null, mine: { ...shared, answer: 'accept', answeredAt: kst(1, 14) }, theirs: { ...shared, answer: 'accept', answeredAt: kst(1, 14) }, ...over });

describe('무시 한 번 (설계 4.1)', () => {
  it('둘 다 공개한 뒤 상대가 수락했는데 답하지 않고 닫히면 닫힌 기한에 한 번이다', () => {
    const f = ignoredLetter(kst(1, 12));
    expect(ignoredAt(f, 'me')).toEqual(f.expiresAt);
  });

  it('상대의 수락은 마감 24시간 전 정각까지만 센다', () => {
    const f = ignoredLetter(kst(1, 12));
    const at = (answeredAt: Date) => ignoredAt({ ...f, theirs: { ...f.theirs, answeredAt } }, 'me');
    expect(at(later(f.expiresAt, -24 * HOUR))).toEqual(f.expiresAt);
    expect(at(later(f.expiresAt, -24 * HOUR + 1))).toBeNull();
  });

  it('첫인사가 없으면 둘 다, 첫 답장이 없으면 받은 쪽만', () => {
    expect(ignoredAt(connected({ outcome: 'noGreeting', outcomeAt: kst(3) }), 'me')).toEqual(kst(3));
    expect(ignoredAt(connected({ outcome: 'noReply', outcomeAt: kst(4), firstMessageBy: 'you' }), 'me')).toEqual(kst(4));
    expect(ignoredAt(connected({ outcome: 'noReply', outcomeAt: kst(4), firstMessageBy: 'me' }), 'me')).toBeNull();
  });

  it('상대가 끝났어요를 알리면 사라진 쪽만, 알린 때에', () => {
    const f = connected({ outcome: 'established', outcomeAt: kst(3), endReason: 'faded', endedAt: kst(9), endedBy: 'you' });
    expect(ignoredAt(f, 'me')).toEqual(kst(9));
    expect(ignoredAt({ ...f, endedBy: 'me' }, 'me')).toBeNull();
  });

  it('넘기기·정중히 끝내기·일찍 끝낸 대화·따로 검토·끊긴 편지는 세지 않는다', () => {
    const answered = { ...shared, answer: 'accept', answeredAt: kst(1, 14) };
    expect(ignoredAt(letter({ status: 'passed', closedReason: 'pass', mine: { ...shared, answer: 'pass', answeredAt: kst(2) }, theirs: answered }), 'me')).toBeNull();
    expect(ignoredAt(connected({ outcome: 'established', endReason: 'polite', endedAt: kst(9), endedBy: 'you' }), 'me')).toBeNull();
    expect(ignoredAt(connected({ outcome: 'endedEarly', outcomeAt: kst(2) }), 'me')).toBeNull();
    expect(ignoredAt(connected({ status: 'expired', closedReason: 'cutoff', outcome: 'review', outcomeAt: kst(2) }), 'me')).toBeNull();
    expect(ignoredAt(letter({ closedReason: 'cutoff', mine: shared, theirs: answered }), 'me')).toBeNull();
  });

  it('기한이 지난 뒤 차단·탈퇴로 끊겨도 이미 생긴 무시는 남는다 — 차단으로 벗어나지 못한다', () => {
    const cut = { status: 'expired', closedReason: 'cutoff', closedAt: kst(12) };
    expect(ignoredAt(connected({ ...cut, outcome: 'noReply', outcomeAt: kst(4), firstMessageBy: 'you' }), 'me')).toEqual(kst(4));
    expect(ignoredAt(connected({ ...cut, outcome: 'established', outcomeAt: kst(3), endReason: 'faded', endedAt: kst(9), endedBy: 'you' }), 'me')).toEqual(kst(9));
    expect(ignoredAt(connected({ ...cut, outcome: 'endedEarly', outcomeAt: kst(2) }), 'me')).toBeNull();
  });

  it('기한 전에 탈퇴·정지된 상대와의 일은 세지 않는다 — 답할 수 없었다', () => {
    const f = ignoredLetter(kst(1, 12));
    expect(ignoredAt({ ...f, partnerGoneAt: later(f.expiresAt, -1) }, 'me')).toBeNull();
    expect(ignoredAt({ ...f, partnerGoneAt: f.expiresAt }, 'me')).toEqual(f.expiresAt);
    expect(ignoredAt(connected({ outcome: 'noGreeting', outcomeAt: kst(3), partnerGoneAt: kst(2) }), 'me')).toBeNull();
  });

  it('프로필 공개에 답하지 않은 편지는 세지 않는다', () => {
    expect(ignoredAt(letter({ theirs: shared }), 'me')).toBeNull();
    expect(ignoredAt(letter({ mine: shared, theirs: shared }), 'me')).toBeNull();
  });
});

describe('거듭되면 편지가 준다 (설계 4.2)', () => {
  // 12-08(화)에 닫히는 편지와 그 앞의 하나
  const second = ignoredLetter(kst(5, 12));
  const first = (gap: number) => ignoredLetter(later(second.sentAt, -gap));

  it('간격 90일까지 — 다음 월요일 0시부터 30일', () => {
    const ranges = slowRanges([second, first(90 * DAY)], none, 'me', kst(14));
    expect(ranges).toEqual([{ from: kst(14), until: later(kst(14), 30 * DAY) }]);
    expect(slowRanges([second, first(90 * DAY + 1)], none, 'me', kst(14))).toEqual([]);
    expect(slowedNow(ranges, later(kst(14), -1))).toBeNull();
    expect(slowedNow(ranges, kst(14))).toEqual(ranges[0]);
    expect(slowedNow(ranges, ranges[0].until)).toBeNull();
  });

  it('한 번이면 줄지 않는다', () => {
    expect(slowRanges([second], none, 'me', kst(14))).toEqual([]);
  });

  it('그 사이 또 세어지면 그다음 월요일부터 다시 30일 — 그 전에는 늘어난 것이 보이지 않는다', () => {
    const third = ignoredLetter(kst(13, 12)); // 12-16(수) 닫힘
    const ranges = slowRanges([first(DAY), second, third], none, 'me', kst(14));
    expect(slowedNow(ranges, kst(20))?.until).toEqual(later(kst(14), 30 * DAY));
    expect(slowedNow(ranges, kst(21))).toEqual({ from: kst(21), until: later(kst(21), 30 * DAY) });
  });

  it('신고는 안내 때(월요일 10시) 전이면 빼고, 뒤에 하면 그대로 센다', () => {
    const facts = [first(DAY), second];
    const report = (at: Date): SafetyMarks => ({ reports: [{ partnerId: second.partnerId, at }], blocks: [] });
    expect(slowRanges(facts, report(later(kst(14, 10), -1)), 'me', kst(14))).toEqual([]);
    expect(slowRanges(facts, report(kst(14, 10)), 'me', kst(14))).toHaveLength(1);
    // 다른 말에 밀려 아직 알리지 못했으면 그때까지 한 신고도 인정한다
    for (const noted of [null, kst(7)]) expect(slowRanges(facts, report(kst(14, 15)), 'me', noted)).toEqual([]);
    expect(slowRanges(facts, { reports: [{ partnerId: facts[0].partnerId, at: kst(10) }], blocks: [] }, 'me', kst(14))).toEqual([]);
  });

  it('차단은 기한 전에 했을 때만 뺀다', () => {
    const facts = [first(DAY), second];
    const block = (at: Date): SafetyMarks => ({ reports: [], blocks: [{ partnerId: second.partnerId, at }] });
    expect(slowRanges(facts, block(later(second.expiresAt, -1)), 'me', kst(14))).toEqual([]);
    expect(slowRanges(facts, block(second.expiresAt), 'me', kst(14))).toHaveLength(1);
  });
});

describe('노쇼 (설계 5.1)', () => {
  const story = (partnerId: string, at: Date, over: Partial<NoShowStory> = {}): NoShowStory => ({ appointmentId: `${partnerId}-${at.getTime()}`, partnerId, when: later(at, -DAY), at, ...over });
  const second = story('b', kst(15, 20)); // 화요일
  const first = (gap: number) => story('a', later(second.at, -gap));
  const trigger = (stories: NoShowStory[], now: Date, opts: { used?: string[]; safety?: SafetyMarks; myBlocks?: SafetyMarks['blocks'] } = {}) =>
    noShowTrigger(stories, new Set(opts.used ?? []), opts.safety ?? none, opts.myBlocks ?? [], now);

  it('서로 다른 두 사람이 180일 안에 — 다음 월요일 10시부터', () => {
    const stories = [second, first(180 * DAY)];
    expect(trigger(stories, later(kst(21, 10), -1))).toBeNull();
    expect(trigger(stories, kst(21, 10))).toEqual({ at: second.at, appointmentIds: [stories[1].appointmentId, second.appointmentId] });
    expect(trigger([second, first(180 * DAY + 1)], kst(21, 10))).toBeNull();
  });

  it('같은 사람이 두 번 답한 것은 한 사람이다', () => {
    expect(trigger([second, story('b', kst(10))], kst(21, 10))).toBeNull();
  });

  it('쓴 답은 다시 쓰지 않는다', () => {
    const one = first(DAY);
    expect(trigger([one, second], kst(28, 10), { used: [one.appointmentId, second.appointmentId] })).toBeNull();
    expect(trigger([one, second, story('c', kst(22))], kst(28, 10), { used: [one.appointmentId, second.appointmentId] })).toBeNull();
  });

  it('안내 전에 온 다른 답도 그 안내에 함께 묶는다', () => {
    const third = story('c', kst(18));
    expect(trigger([first(DAY), second, third], kst(21, 10))?.appointmentIds).toContain(third.appointmentId);
  });

  it('내가 안내 전에 신고했거나 약속 전에 차단한 상대의 답은 세지 않는다', () => {
    const stories = [first(DAY), second];
    expect(trigger(stories, kst(21, 10), { safety: { reports: [{ partnerId: 'b', at: kst(20) }], blocks: [] } })).toBeNull();
    expect(trigger(stories, kst(21, 10), { myBlocks: [{ partnerId: 'b', at: later(second.when, -1) }] })).toBeNull();
    expect(trigger(stories, kst(21, 10), { myBlocks: [{ partnerId: 'b', at: second.when }] })).not.toBeNull();
  });
});

describe('안내의 단계 (설계 5.1)', () => {
  const noticedAt = kst(14, 10);
  const base = { noticedAt, appealAt: null, decision: null, decidedAt: null };
  const pauseFrom = later(noticedAt, 3 * DAY);

  it('사정을 보내지 않으면 3일 뒤부터 30일 멈춘다', () => {
    expect(caseStage(base, noticedAt)).toEqual({ stage: 'notice', pauseFrom: pauseFrom.toISOString() });
    expect(caseStage(base, later(pauseFrom, -1))?.stage).toBe('notice');
    expect(caseStage(base, pauseFrom)).toEqual({ stage: 'paused', until: later(pauseFrom, 30 * DAY).toISOString() });
    expect(caseStage(base, later(pauseFrom, 30 * DAY))).toBeNull();
  });

  it('읽는 동안에는 3일이 지나도 멈추지 않는다', () => {
    expect(caseStage({ ...base, appealAt: kst(15) }, later(pauseFrom, 10 * DAY))).toEqual({ stage: 'reviewing' });
  });

  it('예정대로 멈춤은 3일과 결정한 때 중 늦은 쪽부터', () => {
    const early = { ...base, appealAt: kst(15), decision: 'rejected', decidedAt: kst(15, 12) };
    expect(caseStage(early, kst(16))).toEqual({ stage: 'notice', pauseFrom: pauseFrom.toISOString(), appealRejected: true });
    const late = { ...early, decidedAt: kst(19) };
    expect(caseStage(late, kst(19))).toEqual({ stage: 'paused', until: later(kst(19), 30 * DAY).toISOString(), appealRejected: true });
  });

  it('받아들이면 멈추지 않고, 7일 동안 결과를 보인다', () => {
    const c = { ...base, appealAt: kst(15), decision: 'accepted', decidedAt: kst(16) };
    expect(caseStage(c, later(pauseFrom, DAY))).toEqual({ stage: 'accepted' });
    expect(caseStage(c, kst(23))).toBeNull();
  });
});

describe('기다림 (설계 6장)', () => {
  const mine = shared;
  it('상대가 할 일을 하지 않아 닫힌 편지만 받지 못한 편지다', () => {
    expect(undelivered(letter({ mine }))).toBe(true);
    expect(undelivered(letter({ mine: { ...shared, answer: 'accept', answeredAt: kst(2) }, theirs: shared }))).toBe(true);
    expect(undelivered(letter())).toBe(false);
    expect(undelivered(letter({ theirs: shared }))).toBe(false);
    expect(undelivered(letter({ mine, theirs: shared }))).toBe(false);
    expect(undelivered(letter({ mine, closedReason: 'cutoff' }))).toBe(false);
    expect(undelivered(letter({ mine, status: 'open', closedReason: null, closedAt: null }))).toBe(false);
  });

  it('받은 편지는 닫히거나 이어진 것 중 받지 못한 편지를 뺀 마지막 것', () => {
    expect(lastReceivedAt([])).toBeNull();
    const got = letter({ sentAt: kst(5) });
    const open = letter({ sentAt: kst(20), status: 'open', closedReason: null, closedAt: null });
    expect(lastReceivedAt([got, letter({ sentAt: kst(12), mine }), open])).toEqual(kst(5));
    expect(hasOpenLetter([got, open])).toBe(true);
    expect(hasOpenLetter([got])).toBe(false);
  });

  const partnerPassed = (day: number, over: Partial<LetterFact> = {}) =>
    letter({ sentAt: kst(day), status: 'passed', closedReason: 'pass', closedAt: kst(day, 5), theirs: { ...empty, answer: 'pass', answeredAt: kst(day, 5) }, ...over });

  it('연속 넘겨짐 — 공개 뒤 넘긴 것도 세고, 내가 넘긴 것과 만료는 건너뛰고, 상대가 공개를 허락한 편지에서 끊긴다', () => {
    const facts = [
      partnerPassed(1),
      letter({ sentAt: kst(2), mine: shared, theirs: shared }),
      partnerPassed(3),
      letter({ sentAt: kst(4), status: 'passed', closedReason: 'pass', mine: { ...empty, answer: 'pass', answeredAt: kst(4) } }),
      letter({ sentAt: kst(5), mine: shared }),
      partnerPassed(6, { theirs: { ...shared, answer: 'pass', answeredAt: kst(6, 5) } }),
    ];
    expect(passStreak(facts).map((f) => f.sentAt)).toEqual([kst(6), kst(3)]);
  });

  const wait = { days: 10, sinceAt: null, longSince: kst(12, 10) };
  it('열흘이 차면 오래 기다린 사람이고, 그 뒤 편지를 받으면 풀린다', () => {
    expect(longWaitSince([], wait)).toEqual(kst(12, 10));
    expect(longWaitSince([], { ...wait, days: 9 })).toBeNull();
    expect(longWaitSince([letter({ sentAt: kst(13) })], wait)).toBeNull();
    expect(effectiveDays([letter({ sentAt: kst(13) })], wait)).toBe(0);
    expect(longWaitSince([letter({ sentAt: kst(13), mine: shared })], wait)).toEqual(kst(12, 10));
    expect(longWaitSince([], null)).toBeNull();
  });

  it('연속 5번 넘겨지면 다섯 번째에 오래 기다린 사람이 된다', () => {
    const four = [1, 2, 3, 4].map((d) => partnerPassed(d));
    expect(longWaitSince(four, null)).toBeNull();
    expect(longWaitSince([...four, partnerPassed(5), partnerPassed(6)], null)).toEqual(kst(5, 5));
  });

  it('힘든 순간 — 넘겨짐, 받지 못한 편지, 첫인사에 답 없음, 상대가 사라짐', () => {
    expect(lastHardMoment([letter()], 'me')).toBeNull();
    expect(lastHardMoment([partnerPassed(3)], 'me')).toEqual(kst(3, 5));
    const silent = letter({ mine: shared });
    expect(lastHardMoment([silent], 'me')).toEqual(silent.closedAt);
    expect(lastHardMoment([connected({ outcome: 'noReply', outcomeAt: kst(6), firstMessageBy: 'me' })], 'me')).toEqual(kst(6));
    expect(lastHardMoment([connected({ outcome: 'noReply', outcomeAt: kst(6), firstMessageBy: 'you' })], 'me')).toBeNull();
    expect(lastHardMoment([connected({ endReason: 'faded', endedAt: kst(8), endedBy: 'me' })], 'me')).toEqual(kst(8));
  });
});

describe('때', () => {
  it('다음 월요일 — 월요일이면 그다음 주', () => {
    expect(nextKstMonday(kst(20, 23))).toEqual(kst(21));
    expect(nextKstMonday(kst(21))).toEqual(kst(28));
  });

  it('말은 10시부터 21시 전까지, 날짜는 한국 날짜', () => {
    expect([9, 10, 20, 21].map((h) => noticeHour(kst(21, h)))).toEqual([false, true, true, false]);
    expect(kstDayKey(kst(21))).toBe('2026-12-21');
    expect(kstDayKey(later(kst(21), -1))).toBe('2026-12-20');
  });
});
