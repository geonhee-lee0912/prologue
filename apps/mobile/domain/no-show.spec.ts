import { describe, expect, it } from 'vitest';
import { emptyState } from './fixtures';
import { answerMeetingFollowup } from './actions';
import { meetingFeedbackKey } from './meeting-feedback';
import { decideMockNoShowAppeal, noShowStatus, noShowTriggers, submitNoShowAppeal } from './no-show';
import type { AppState } from './types';

const DAY = 86_400_000;
const base = new Date(2026, 10, 1, 12);
const at = (days: number) => new Date(+base + days * DAY);
const report = (partnerId: string, days: number) => ({ partnerId, at: at(days).toISOString() });
const withReports = (...reports: AppState['noShowReports']): AppState => ({ ...emptyState(), noShowReports: reports });

describe('노쇼 집계 (컨셉 v2 4.4)', () => {
  it('한 사람이 여러 번 알려도, 180일보다 멀리 떨어진 두 명도 멈추지 않는다', () => {
    expect(noShowTriggers([report('a', 0), report('a', 10)])).toEqual([]);
    expect(noShowTriggers([report('a', 0), report('b', 181)])).toEqual([]);
  });
  it('180일 안 서로 다른 두 명이면 알리고, 3일 뒤 30일 멈춘다', () => {
    const state = withReports(report('a', 0), report('b', 100));
    expect(noShowStatus(state, at(99)).kind).toBe('none');
    expect(noShowStatus(state, at(100))).toEqual({ kind: 'notice', triggeredAt: +at(100), pauseFrom: +at(103) });
    expect(noShowStatus(state, at(103))).toEqual({ kind: 'paused', triggeredAt: +at(100), until: +at(133) });
    expect(noShowStatus(state, at(133)).kind).toBe('none');
  });
  it('소명은 알림 기간에 한 번 보내고, 사람이 볼 때까지 멈추지 않는다', () => {
    const state = withReports(report('a', 0), report('b', 100));
    expect(submitNoShowAppeal(state, '사정이 있었어요', at(99))).toBe(state);
    const appealed = submitNoShowAppeal(state, '  사정이 있었어요  ', at(101));
    expect(appealed.noShowAppeal).toMatchObject({ text: '사정이 있었어요', status: 'reviewing' });
    expect(submitNoShowAppeal(appealed, '다시', at(101))).toBe(appealed);
    expect(noShowStatus(appealed, at(110)).kind).toBe('reviewing');
    expect(noShowStatus(decideMockNoShowAppeal(appealed, 'accepted', at(110)), at(110)).kind).toBe('none');
    const rejected = decideMockNoShowAppeal(appealed, 'rejected', at(110));
    expect(noShowStatus(rejected, at(110))).toEqual({ kind: 'paused', triggeredAt: +at(100), until: +at(140) });
    const early = decideMockNoShowAppeal(appealed, 'rejected', at(101.5));
    expect(noShowStatus(early, at(102))).toEqual({ kind: 'notice', triggeredAt: +at(100), pauseFrom: +at(103), appealRejected: true });
    expect(submitNoShowAppeal(early, '한 번 더', at(102))).toBe(early);
    expect(noShowStatus(early, at(103)).kind).toBe('paused');
  });
  it('한 번 판정에 쓴 이야기는 다음 판정에 다시 쓰지 않는다', () => {
    expect(noShowTriggers([report('a', 0), report('b', 10), report('c', 50)])).toEqual([+at(10)]);
  });
});

describe('만남 뒤 "상대가 나오지 않았어요"', () => {
  it('노쇼로 기록하고 위로만 건넨다', () => {
    const now = new Date(2026, 10, 2, 10);
    const meeting: AppState['meetings'][number] = { connectionId: 'c1', date: new Date(2026, 10, 1, 19).toISOString(), askedAt: now.toISOString(), feedbackGiven: false };
    const state: AppState = { ...emptyState(), meetings: [meeting],
      connections: [{ id: 'c1', name: '상대', photoUri: null, letterId: 'l1', connectedAt: base.toISOString(), ended: false, celebrated: true, lastReadAt: null, messages: [] }] };
    const next = answerMeetingFollowup(state, meetingFeedbackKey(meeting), { kind: 'attendance', value: 'noShow' }, { now, newId: () => 'x' });
    expect(next.meetings[0].attendance).toBe('noShow');
    expect(JSON.stringify(next.galpiMessages)).toContain('속상했겠어요');
    expect(JSON.stringify(next.galpiMessages)).not.toContain('멤버십');
  });
});
