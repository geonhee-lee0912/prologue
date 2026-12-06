import { describe, expect, it, vi } from 'vitest';
import { letterAlertPreview, previewRecipient } from '../mock/letter-alert-preview';
import { liveSessionSubject } from '../lib/session-subject';
import { letterNotificationTarget, listenForLetterTaps } from './letter-notification';
import { letterCardView } from './letters';
import { visibleGalpiMessages } from './galpi-read';

const now = new Date('2026-11-29T12:00:00+09:00');
const mailbox = letterAlertPreview(now);
const data = { kind: 'intro-letter', letterId: 'L-one' };
const response = (id: string, payload: unknown = data, action = 'tap') => ({
  actionIdentifier: action, notification: { request: { identifier: id, content: { data: payload } } },
});

describe('내가 받은 편지 도착 알림', () => {
  it('이전 알림은 원본 카드에 닿고 닫힌 편지는 종료 사유만 남는다', () => {
    const nextLetterId = mailbox.letters[1].id;
    const target = letterNotificationTarget(mailbox, previewRecipient, { ...data, url: '/letter/' + nextLetterId });
    expect(target).toEqual({ pathname: '/galpi/chat', params: { message: 'g-L-one' } });
    expect(letterNotificationTarget(mailbox, previewRecipient, { ...data, letterId: nextLetterId })?.params.message).toBe('g-' + nextLetterId);
    expect(visibleGalpiMessages(mailbox, now).some(m => m.id === target?.params.message)).toBe(true);
    expect(visibleGalpiMessages(mailbox, now).some(m => m.kind === 'text' && m.followsLetterId === data.letterId)).toBe(false);
    expect(letterCardView(mailbox.letters[0], now, false)).toEqual({ kind: 'line', text: '응답 기한이 지나 이번 소개가 끝났어요.' });
  });

  it('계정·원본 편지·내 카드가 모두 일치해야 열 수 있다', () => {
    for (const account of [null, '', 'other-preview']) expect(letterNotificationTarget(mailbox, account, data)).toBeNull();
    for (const payload of [null, [], {}, { kind: 'intro-letter' }, { ...data, letterId: ' ' }, { ...data, kind: 'event' },
      { ...data, letterId: 'absent' }]) expect(letterNotificationTarget(mailbox, previewRecipient, payload)).toBeNull();
    expect(letterNotificationTarget({ ...mailbox, letters: [] }, previewRecipient, data)).toBeNull();
    expect(letterNotificationTarget({ ...mailbox, galpiMessages: [] }, previewRecipient, data)).toBeNull();
  });

  it('종료된 세션·빈 세션·손상된 토큰에서는 계정을 가져오지 않는다', () => {
    const fixture = (sub: string, exp: number) => 'test.' + Buffer.from(JSON.stringify({ sub, exp })).toString('base64url') + '.test';
    expect(liveSessionSubject(fixture('preview', now.getTime() / 1000 + 1), +now)).toBe('preview');
    expect(liveSessionSubject(fixture('preview', now.getTime() / 1000), +now)).toBeNull();
    expect(liveSessionSubject(fixture('', now.getTime() / 1000 + 1), +now)).toBeNull();
    expect(liveSessionSubject(null)).toBeNull();
    expect(liveSessionSubject('unreadable')).toBeNull();
  });

  it('앱 시작과 리스너에 같은 탭이 재전달되어도 한 번만 처리하고 다른 알림은 보존한다', () => {
    let last: ReturnType<typeof response> | null = response('a');
    let emit!: (r: ReturnType<typeof response>) => void;
    const received = vi.fn();
    const remove = vi.fn();
    const clear = vi.fn(() => { last = null; });
    const stop = listenForLetterTaps({ defaultAction: 'tap', last: () => last, clear, listen: listener => {
      emit = listener;
      return { remove };
    } }, received);
    emit(response('a'));
    expect(received).toHaveBeenCalledTimes(1);
    expect(clear).toHaveBeenCalledTimes(1);
    last = response('event', { kind: 'event' });
    emit(last);
    emit(response('custom-action', data, 'dismiss'));
    emit(response(''));
    emit(response('b'));
    expect(received).toHaveBeenCalledTimes(2);
    expect(clear).toHaveBeenCalledTimes(1);
    stop();
    expect(remove).toHaveBeenCalledOnce();
  });
});
