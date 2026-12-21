import { describe, expect, it } from 'vitest';
import { findForbidden } from '../copy';
import { quickReplyOptions } from '../galpi/contract';
import { POLICY } from '../policy';
import { MEETING_COPY, MEETING_PLACES, attendanceAnswerUntil, attendanceAskDay, declineMeetingText, isMeetingVenueId, meetingAcceptanceText, proposalSummary } from './appointments';

// KST 시각을 UTC Date 로 — 테스트가 어느 시간대에서 돌아도 같다
const kst = (iso: string) => new Date(`${iso}+09:00`);

describe('약속 문장 — 한국 시각으로', () => {
  const before = { when: kst('2026-12-24T18:30:00').toISOString(), place: '어니언 성수', address: '서울 성동구 아차산로9길 8' };

  it('처음 확정·장소·날짜·시간 바뀜 (앱 문장 그대로)', () => {
    expect(meetingAcceptanceText(before)).toBe('어니언 성수 약속이 확정됐어요');
    expect(meetingAcceptanceText({ ...before, place: '카페' }, before)).toBe('약속 장소가 변경됐어요');
    expect(meetingAcceptanceText({ ...before, place: '카페', when: kst('2026-12-24T19:00:00').toISOString() }, before)).toBe('약속 일정과 장소가 변경됐어요');
    expect(meetingAcceptanceText({ ...before, when: kst('2026-12-25T18:30:00').toISOString() }, before)).toBe('약속 일정이 변경됐어요');
    expect(meetingAcceptanceText({ ...before, when: kst('2026-12-24T19:00:00').toISOString() }, before)).toBe('약속 시간이 오후 6시 30분에서 7시로 변경됐어요');
    expect(meetingAcceptanceText({ ...before, when: kst('2026-12-24T10:15:00').toISOString() }, before)).toBe('약속 시간이 오후 6시 30분에서 오전 10시 15분으로 변경됐어요');
  });

  it('거절 문장과 카드 요약', () => {
    expect(declineMeetingText(true)).toBe('원래 약속대로 만나요');
    expect(declineMeetingText(false)).toBe('조금 더 이야기하고 싶어요');
    expect(proposalSummary(false, kst('2026-12-24T18:30:00').toISOString(), '카페')).toMatch(/^약속 제안 · 12월 24일 .+ · 카페$/);
    expect(proposalSummary(true, kst('2026-12-24T18:30:00').toISOString(), '카페')).toMatch(/^약속 변경 제안 · /);
  });

  it('예시 장소 번호만 받는다', () => {
    expect(MEETING_PLACES).toHaveLength(3);
    expect(isMeetingVenueId('onion-seongsu')).toBe(true);
    expect(isMeetingVenueId('made-up')).toBe(false);
  });
});

describe('다음 날 참석 묻기 — 한국 날짜·10시', () => {
  const when = kst('2026-12-24T19:00:00');
  it.each([
    ['2026-12-24T23:00:00', null],
    ['2026-12-25T09:59:00', null],
    ['2026-12-25T10:00:00', 1],
    ['2026-12-26T10:00:00', 2],
    ['2026-12-26T09:00:00', null],
    ['2026-12-27T10:00:00', null],
  ])('%s → %s', (now, day) => {
    expect(attendanceAskDay(when, kst(now))).toBe(day);
  });

  it('답은 이틀째가 끝날 때까지', () => {
    expect(attendanceAnswerUntil(when).toISOString()).toBe(kst('2026-12-27T00:00:00').toISOString());
  });

  it('참석 버튼 다섯과 문구', () => {
    expect(quickReplyOptions({ type: 'meeting_attendance' }).map((o) => o.key)).toEqual(['met', 'postponed', 'notMet', 'noShow', 'declined']);
    expect(POLICY.meeting).toEqual({ placeMaxChars: 60, addressMaxChars: 120, askFromKstHour: 10 });
    const texts = [MEETING_COPY.askYesterday, MEETING_COPY.askDayBefore, ...Object.values(MEETING_COPY.attendanceLabels), ...Object.values(MEETING_COPY.ack), MEETING_COPY.cancelledNote('카페')];
    for (const text of texts) {
      expect(findForbidden(text), text).toEqual([]);
      expect(text).not.toContain('{');
    }
  });
});
