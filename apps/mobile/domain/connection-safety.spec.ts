import { afterEach, describe, expect, it } from 'vitest';
import { firstLetterReplyPreview, placeChangePreview, SCENARIOS } from '../mock/scenarios';
import { useAppStore } from '../state/app-store';
import { confirmedMeeting, sendToPerson } from './actions';
import { buildChatList } from './chat-list';
import { blockIntroduction, findSafetySubject } from './connection-safety';
import { collectHomeEvents } from './home';
import { connectedFriendProfile, letterStampPhoto, revealedProfile } from './letters';
import { ticketStatus } from './ticket-wallet';

const now = new Date(2026, 10, 28, 18);
const ctx = { now, newId: () => 'example' };
afterEach(() => useAppStore.getState().loadScenario('firstRun'));

describe('차단 이후 소개와 약속', () => {
  it('차단한 연결만 닫고 새 메시지·옛 프로필·예정 약속과 후속 질문을 숨긴다', () => {
    const source = placeChangePreview(now, true);
    const [room] = source.connections;
    const other = { ...room, id: 'other-room', letterId: 'other-letter' };
    const past = { connectionId: room.id, date: new Date(+now - 86400000).toISOString(), feedbackGiven: false };
    const before = { ...source, askingMeetingFeedback: room.id, connections: [room, other], meetings: [...source.meetings, past] };
    const next = blockIntroduction(before, { roomId: room.id }, now);
    expect(next.connections[0]).toMatchObject({ ended: true, blockedByMe: true, endKind: 'review', photoUri: null });
    expect(next.connections[1]).toBe(other);
    expect(next.meetings).toEqual([past]);
    expect(next.askingMeetingFeedback).toBeNull();
    expect(confirmedMeeting(next.meetings, next.connections[0], source.meetings[0].proposalId, now)).toBeUndefined();
    expect(collectHomeEvents(next, now).some(e => e.kind === 'meetingNextDay')).toBe(false);
    expect(sendToPerson(next, room.id, '메시지', ctx)).toBe(next);
    expect(connectedFriendProfile(next.connections[0], next.letters)).toBeNull();
    expect(revealedProfile(next.letters[0])).toBeNull();
    expect(buildChatList(next).past).toHaveLength(0);
    expect(buildChatList(next).active.map(c => c.id)).toEqual([other.id]);
    expect(blockIntroduction(next, { letterId: room.letterId }, now)).toBe(next);
  });
  it('열린 편지는 프로필 공개 전에도 차단할 수 있고 닫힌 편지 링크가 이름을 다시 열지 않는다', () => {
    const source = SCENARIOS.letterOne(now);
    const [letter] = source.letters;
    const target = { letterId: letter.id };
    const closed = blockIntroduction(source, target, now);
    expect(closed.letters[0]).toMatchObject({ status: 'passed', blockedByMe: true });
    expect(letterStampPhoto(closed.letters[0], now)).toBeNull();
    expect(findSafetySubject(closed, target, now)?.blocked).toBe(true);
    for (const status of ['passed', 'partnerDeclined', 'expired'] as const) {
      const finished = { ...source, letters: [{ ...letter, status }] };
      expect(findSafetySubject(finished, target, now)).toBeNull();
      expect(blockIntroduction(finished, target, now)).toBe(finished);
    }
    expect(findSafetySubject(source, target, new Date(letter.expiresAt))).toBeNull();
    expect(findSafetySubject(source, { ...target, roomId: 'missing' }, now)).toBeNull();
  });
  it('신고를 중복 기록하지 않고, 첫 답장 전 신고로 끝낸 대화의 예약권은 자동 차감하지 않는다', () => {
    const replied = firstLetterReplyPreview(new Date());
    // 상대의 첫 답장이 오면 연결 1회가 성립하므로(컨셉 v2 3.4) 첫 답장 전 상태로 본다
    const state = { ...replied, connections: replied.connections.map(c => ({ ...c, messages: c.messages.filter(m => m.from !== 'them') })) };
    const [room] = state.connections;
    useAppStore.setState(state);
    const store = useAppStore.getState;
    const key = JSON.stringify(['room', room.id]);
    store().recordPreviewReport(key);
    store().recordPreviewReport(key);
    expect(store().reportReceipts).toHaveLength(1);
    expect(Object.keys(store().reportReceipts[0]).sort()).toEqual(['at', 'key']);
    store().endConnection(room.id);
    expect(store().connections[0].endKind).toBe('review');
    const held = state.tickets.find(t => t.id === state.letters[0].reservedTicketId)!;
    expect(ticketStatus(held, store().letters, store().connections, new Date())).toBe('review');
  });
});
