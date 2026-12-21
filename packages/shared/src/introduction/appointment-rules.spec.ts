import { describe, expect, it } from 'vitest';
import { planAccept, planCancel, planDecline, planPropose, toCancelOnEnd, type AppointmentState } from './appointment-rules';

const NOW = new Date('2026-12-20T03:00:00.000Z');
const later = (h: number) => new Date(NOW.getTime() + h * 3_600_000);
const me = 'me';
const them = 'them';
const appt = (over: Partial<AppointmentState> & { id: string }): AppointmentState =>
  ({ proposerId: them, when: later(48), place: '어니언 성수', status: 'pending', ...over });

describe('약속 보내기 (앱 sendToPerson 과 같은 규칙)', () => {
  it('새 제안은 아무것도 바꾸지 않는다', () => {
    expect(planPropose([], me, { when: later(24), place: ' 카페 ' }, NOW)).toEqual({ ok: true, replace: [] });
  });

  it('지난 시각·빈 장소는 거절한다', () => {
    expect(planPropose([], me, { when: NOW, place: '카페' }, NOW)).toEqual({ ok: false, reason: 'past' });
    expect(planPropose([], me, { when: later(1), place: '  ' }, NOW)).toEqual({ ok: false, reason: 'blank' });
  });

  it('내 답 기다리는 제안만 고칠 수 있고, 고치면 이전 카드는 이전 제안이 된다', () => {
    const mine = appt({ id: 'a1', proposerId: me });
    expect(planPropose([mine], me, { when: later(30), place: '카페', editOf: 'a1' }, NOW)).toEqual({ ok: true, replace: ['a1'] });
    expect(planPropose([appt({ id: 'a2' })], me, { when: later(30), place: '카페', editOf: 'a2' }, NOW)).toEqual({ ok: false, reason: 'notEditable' });
  });

  it('받은 제안에 변경 제안을 하면 받은 카드는 이전 제안이 된다. 내 제안에는 답할 수 없다', () => {
    expect(planPropose([appt({ id: 'a1' })], me, { when: later(30), place: '카페', replyTo: 'a1' }, NOW)).toEqual({ ok: true, replace: ['a1'] });
    expect(planPropose([appt({ id: 'a1', proposerId: me })], me, { when: later(30), place: '카페', replyTo: 'a1' }, NOW))
      .toEqual({ ok: false, reason: 'notAnswerable' });
  });

  it('같은 내용으로는 다시 보내지 않는다', () => {
    const got = appt({ id: 'a1', when: later(30), place: '카페' });
    expect(planPropose([got], me, { when: later(30), place: '카페', replyTo: 'a1' }, NOW)).toEqual({ ok: false, reason: 'unchanged' });
  });

  it('확정 약속의 변경 제안 — 확정 약속은 남고, 같은 약속의 다른 변경 제안은 이전 제안이 된다', () => {
    const confirmed = appt({ id: 'c1', status: 'confirmed' });
    const otherChange = appt({ id: 'r1', revisionOfId: 'c1' });
    expect(planPropose([confirmed, otherChange], me, { when: later(30), place: '카페', replyTo: 'c1' }, NOW))
      .toEqual({ ok: true, revisionOf: 'c1', replace: ['r1'] });
  });

  it('변경 제안에 다시 변경 제안을 하면 같은 확정 약속을 잇는다', () => {
    const confirmed = appt({ id: 'c1', status: 'confirmed', proposerId: me });
    const change = appt({ id: 'r1', revisionOfId: 'c1' });
    expect(planPropose([confirmed, change], me, { when: later(31), place: '카페', replyTo: 'r1' }, NOW))
      .toEqual({ ok: true, revisionOf: 'c1', replace: ['r1'] });
  });

  it('바꾸려던 확정 약속이 지났거나 사라졌으면 거절한다', () => {
    const gone = appt({ id: 'c1', status: 'cancelled' });
    const change = appt({ id: 'r1', revisionOfId: 'c1' });
    expect(planPropose([gone, change], me, { when: later(31), place: '카페', replyTo: 'r1' }, NOW)).toEqual({ ok: false, reason: 'goneConfirmed' });
  });
});

describe('수락·거절·취소', () => {
  it('받은 제안을 수락한다. 내 제안·지난 제안·이미 바뀐 제안은 수락할 수 없다', () => {
    expect(planAccept([appt({ id: 'a1' })], me, 'a1', NOW)).toEqual({ ok: true, replace: [] });
    expect(planAccept([appt({ id: 'a1', proposerId: me })], me, 'a1', NOW)).toEqual({ ok: false, reason: 'notAnswerable' });
    expect(planAccept([appt({ id: 'a1', when: NOW })], me, 'a1', NOW)).toEqual({ ok: false, reason: 'notAnswerable' });
    expect(planAccept([appt({ id: 'a1', status: 'replaced' })], me, 'a1', NOW)).toEqual({ ok: false, reason: 'notAnswerable' });
  });

  it('변경 제안을 수락하면 원래 약속이 이전 제안이 된다. 원래 약속이 사라졌으면 거절한다', () => {
    const confirmed = appt({ id: 'c1', status: 'confirmed', proposerId: me });
    expect(planAccept([confirmed, appt({ id: 'r1', revisionOfId: 'c1' })], me, 'r1', NOW)).toEqual({ ok: true, replace: ['c1'] });
    expect(planAccept([{ ...confirmed, status: 'cancelled' }, appt({ id: 'r1', revisionOfId: 'c1' })], me, 'r1', NOW))
      .toEqual({ ok: false, reason: 'goneConfirmed' });
  });

  it('받은 제안만 거절한다', () => {
    expect(planDecline([appt({ id: 'a1' })], me, 'a1', NOW)).toEqual({ ok: true, isRevision: false });
    expect(planDecline([appt({ id: 'r1', revisionOfId: 'c1' })], me, 'r1', NOW)).toEqual({ ok: true, isRevision: true });
    expect(planDecline([appt({ id: 'a1', proposerId: me })], me, 'a1', NOW)).toEqual({ ok: false, reason: 'notAnswerable' });
  });

  it('확정된 앞으로의 약속은 누구나 취소하고, 답 기다리는 그 변경 제안도 함께 취소된다', () => {
    const list = [appt({ id: 'c1', status: 'confirmed' }), appt({ id: 'r1', revisionOfId: 'c1' }), appt({ id: 'x', revisionOfId: 'other' })];
    expect(planCancel(list, 'c1', NOW)).toEqual({ ok: true, cancel: ['c1', 'r1'] });
    expect(planCancel([appt({ id: 'c1', status: 'confirmed', when: NOW })], 'c1', NOW)).toEqual({ ok: false, reason: 'notConfirmed' });
    expect(planCancel([appt({ id: 'a1' })], 'a1', NOW)).toEqual({ ok: false, reason: 'notConfirmed' });
  });

  it('대화가 끝나면 앞으로의 확정 약속과 답 기다리는 제안을 취소하고, 지난 약속은 남긴다', () => {
    const list = [
      appt({ id: 'past', status: 'confirmed', when: later(-2) }),
      appt({ id: 'future', status: 'confirmed' }),
      appt({ id: 'open' }),
      appt({ id: 'done', status: 'declined' }),
    ];
    expect(toCancelOnEnd(list, NOW)).toEqual(['future', 'open']);
  });
});
