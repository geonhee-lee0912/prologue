import { POLICY } from '@prologue/shared/policy';
import { describe, expect, it } from 'vitest';
import { buildChatList } from '../domain/chat-list';
import { buildFeed } from '../domain/feed';
import { emptyState } from '../domain/fixtures';
import { selectHome } from '../domain/home';
import { connectedFriendProfile, consentToShare, revealedProfile } from '../domain/letters';
import { acceptMeeting, endConnection, sendToPerson } from '../domain/actions';
import { firstPagePreview, firstReplyPreview, nextPreviewLetter, partnerEndedPreview, showMeetingToRecipient, SCENARIOS, type ScenarioKey } from './scenarios';

const now = new Date(2026, 9, 11, 9, 0);
const keys = Object.keys(SCENARIOS) as ScenarioKey[];

describe('mock 시나리오', () => {
  it('첫 소개 준비 소식과 후속 대화를 함께 받고 첫 편지를 자동으로 기다린다', () => {
    const ready = SCENARIOS.firstIntroReady(now);
    expect(ready.galpiMessages.slice(-2).map(m => m.kind)).toEqual(['firstIntroReady', 'text']);
    expect(nextPreviewLetter(ready, now, false)?.letters).toHaveLength(1);
    expect(buildChatList(ready).galpi).toMatchObject({ preview: '첫 편지를 기다리고 있어요', focusMessageId: 'first-ready' });
    const seen = { ...ready, galpiLastReadAt: now.toISOString() };
    const followUp = seen.galpiMessages.at(-1);
    expect(followUp?.kind).toBe('text');
    if (followUp?.kind === 'text') expect(buildChatList(seen).galpi.preview).toBe(followUp.text);
  });
  it('첫 편지의 후속 말풍선이 와도 홈에서 원래 편지를 열고 공개 동의 전에는 프로필이 보이지 않는다', () => {
    const state = SCENARIOS.letterOne(new Date());
    const [letter] = state.letters;
    const [card, followUp] = state.galpiMessages.slice(-2);
    expect(card).toMatchObject({ kind: 'letter', letterId: letter.id });
    expect(followUp).toMatchObject({ kind: 'text', from: 'galpi', followsLetterId: letter.id });
    expect(buildChatList(state).galpi).toMatchObject({ event: 'letter', focusMessageId: card.id, preview: '첫 소개 편지가 왔어요' });
    expect(revealedProfile(letter)).toBeNull();
    const reason = letter.candidates.find(c => c.id === letter.chosenCandidateId)?.introductionReason;
    const paragraphs = reason?.split(/\n\s*\n/) ?? [];
    expect(paragraphs).toHaveLength(3);
    expect(paragraphs[0]).toMatch(/^제가 소개해 드리고 싶은 도윤 님은/);
    expect(letter.profiles[letter.chosenCandidateId!].selfIntroduction).toContain('지도');
    expect(paragraphs[0]).toContain('지도');
    expect(state.me.selfIntroduction).toContain('경의선숲길');
    expect(paragraphs[1]).toContain('경의선숲길');
    expect(paragraphs[2]).toContain('처음 만난다면');
    for (const unapproved of state.ownLetterStories?.[letter.id] ?? []) {
      expect(reason).not.toContain(unapproved.text);
    }
  });
  it('공개 대기 중에는 가치관이 열리지 않고 상호 동의한 편지에서만 확인한 일화를 읽는다', () => {
    const [letter] = SCENARIOS.letterOne(now).letters;
    const waiting = consentToShare(letter, 'me', now);
    expect(revealedProfile(waiting)).toBeNull();
    const shared = revealedProfile(consentToShare(waiting, 'other', now));
    expect(shared?.approvedValues?.length).toBeGreaterThan(0);
    for (const { title, story } of shared!.approvedValues!) {
      expect(title.trim()).not.toBe('');
      expect(story.trim()).not.toBe('');
      expect(letter.candidates[0].introductionReason).not.toContain(story);
    }
  });
  it('체험이 끝나도 무료 편지를 받고, 열린 편지가 있거나 하루·주 상한에 도달하면 더 받지 않는다', () => {
    const at = (day: number) => new Date(2026, 9, day, 9, 0); // 10월 12일이 월요일
    const base = SCENARIOS.trialEnded(at(12));
    const first = { ...base, ...nextPreviewLetter(base, at(12), false) };
    expect(first.letters).toHaveLength(1);
    expect(nextPreviewLetter(first, at(12), false)).toBeUndefined();
    const closed = { ...first, letters: first.letters.map(l => ({ ...l, status: 'passed' as const })) };
    expect(nextPreviewLetter(closed, at(12), false)).toBeUndefined();
    const second = nextPreviewLetter(closed, at(13), false);
    expect(second?.letters?.[1].chosenCandidateId).not.toBe(first.letters[0].chosenCandidateId);
    const weekFull = { ...closed, letters: [12, 13].map(day => ({ ...closed.letters[0], id: 'past-' + day, sentAt: at(day).toISOString() })) };
    expect(nextPreviewLetter(weekFull, at(14), false)).toBeUndefined();
    expect(nextPreviewLetter(weekFull, at(14), true)?.letters).toHaveLength(3);
    expect(nextPreviewLetter(weekFull, at(19), false)?.letters).toHaveLength(3);
  });
  it('상대가 연결을 끝낸 뒤 내 홈에는 지난 대화와 취소된 약속 기록만 남는다', () => {
    const state = partnerEndedPreview(now);
    const [room] = state.connections;
    expect(state.userName).toBe('지은');
    expect(room.name).toBe('도윤');
    expect(buildChatList(state).active).toHaveLength(0);
    expect(buildChatList(state).past).toEqual([{ id: room.id, name: room.name }]);
    expect(connectedFriendProfile(room, state.letters)).toBeNull();
    expect(state.meetings).toHaveLength(0);
    expect(room.messages.find(m => m.id === 'weekend-walk')?.meetingProposal?.status).toBe('cancelled');
  });
  it('보낸 지점명과 주소가 상대방이 받은 카드와 확정 일정에 이어진다', () => {
    const sender = firstReplyPreview(now);
    const id = sender.connections[0].id;
    const details = { place: '예시 식당 2호점', address: '예시로 12', when: new Date(+now + 86400000).toISOString() };
    const context = { now, newId: () => 'place-offer' };
    const sent = sendToPerson(sender, id, '약속 제안', context, details);
    const recipient = showMeetingToRecipient(sent, now);
    expect(recipient.connections[0].messages.at(-1)).toMatchObject({ from: 'them', meetingProposal: details });
    expect(acceptMeeting(recipient, id, 'place-offer', context).meetings[0]).toMatchObject({
      place: details.place, address: details.address, date: details.when,
    });
  });
  it('두 수신자는 상대의 프로필에서 각자 받은 소개 이유를 읽는다', () => {
    const jieun = firstPagePreview('지은', now);
    const doyun = firstPagePreview('도윤', now);
    expect(jieun.letters[0].candidates[0].introductionReason).toContain('도윤 님은');
    expect(doyun.letters[0].candidates[0].introductionReason).toContain('지은 님과');
    expect(connectedFriendProfile(jieun.connections[0], jieun.letters)?.name).toBe('도윤');
    expect(connectedFriendProfile(doyun.connections[0], doyun.letters)?.name).toBe('지은');
    expect(connectedFriendProfile(jieun.connections[0], doyun.letters)).toBeNull();
    expect(connectedFriendProfile(doyun.connections[0], jieun.letters)).toBeNull();
  });
  it('친구 프로필은 서로 수락한 편지만 열리고 연결을 끝내면 닫힌다', () => {
    const state = SCENARIOS.meetingAndLetter(now);
    const [friend] = state.connections;
    expect(connectedFriendProfile(friend, state.letters)?.name).toBe('민준');
    const incoming = state.letters.find(letter => letter.status === 'open')!;
    expect(connectedFriendProfile({ ...friend, letterId: incoming.id }, state.letters)).toBeNull();
    const ended = endConnection(state, friend.id);
    expect(connectedFriendProfile(ended.connections[0], ended.letters)).toBeNull();
    expect(connectedFriendProfile(undefined, state.letters)).toBeNull();
  });

  it.each(keys)('%s 시나리오는 화면 규칙을 통과한다', (key) => {
    const s = SCENARIOS[key](now);
    expect(() => selectHome(s, now)).not.toThrow();
    expect(() => buildFeed(s, now)).not.toThrow();
    expect(() => buildChatList(s)).not.toThrow();
  });

  it('시나리오마다 친구 탭 첫 장면이 다르다', () => {
    expect(SCENARIOS.firstRun(now).firstRunDone).toBe(false);
    expect(selectHome(SCENARIOS.waiting(now), now).primary.kind).toBe('everyday');
    expect(selectHome(SCENARIOS.considering(now), now).primary.kind).toBe('letterConsidering');
    expect(selectHome(SCENARIOS.interviewMidway(now), now).primary.kind).toBe('interviewResume');
    expect(selectHome(SCENARIOS.letterTwo(now), now).primary.kind).toBe('letterArrived');
    expect(selectHome(SCENARIOS.letterOne(now), now).primary.kind).toBe('letterArrived');
    const m = selectHome(SCENARIOS.meetingAndLetter(now), now);
    expect(m.primary.kind).toBe('meetingNextDay');
    expect(m.secondary?.kind).toBe('letterArrived');
    expect(selectHome(SCENARIOS.connected(now), now).primary.kind).toBe('mutualAccept');
  });
});

describe('가벼운 소개 노출은 기본 꺼짐 (하드룰 3)', () => {
  it('정책 기본값이 꺼짐이다', () => {
    expect(POLICY.lightIntro.exposureDefault).toBe(false);
  });

  it('빈 상태도 꺼짐이다', () => {
    expect(emptyState().settings.lightIntroExposure).toBe(false);
  });

  it.each(keys)('%s 시나리오도 꺼짐이다', (key) => {
    expect(SCENARIOS[key](now).settings.lightIntroExposure).toBe(false);
  });
});
