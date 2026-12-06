import { afterEach, expect, it, vi } from 'vitest';
import { useAppStore } from '../state/app-store';
import { isRowInView, unreadGalpiMessages } from './galpi-read';
import { buildChatList } from './chat-list';
import { INTERVIEW_QUESTIONS } from './galpi-script';

const state = useAppStore.getState;
const week = 7 * 24 * 60 * 60 * 1000;
afterEach(() => {
  vi.useRealTimers();
  state().loadScenario('firstRun');
});

it('첫 전송 실패 후 대화방에 다시 들어와 재시도해도 체험은 저절로 시작되지 않는다', () => {
  vi.useFakeTimers();
  state().loadScenario('firstRun');
  state().startFirstRun();
  const initial = state().galpiMessages.length;
  state().setGalpiDraft('주말에 산책해요.');
  state().sendToGalpi(state().galpiDraft, { offline: true });
  const failed = state().failedGalpiReplies[0];
  expect(state().galpiDraft).toBe('');
  expect(state().trialEndsAt).toBeNull();
  expect(state().galpiMessages).toHaveLength(initial);
  state().beginSession();
  state().openGalpiChat();
  state().setGalpiDraft('다음에 보낼 글');
  state().sendToGalpi('', { retryId: failed.id, offline: true });
  expect(state().failedGalpiReplies).toHaveLength(1);
  vi.advanceTimersByTime(10_000);
  state().sendToGalpi('', { retryId: failed.id });
  expect(state().trialEndsAt).toBeNull();
  expect(state().failedGalpiReplies).toHaveLength(0);
  expect(state().galpiDraft).toBe('다음에 보낼 글');
  state().sendToGalpi('', { retryId: failed.id });
  expect(state().galpiMessages.filter(m => m.from === 'me')).toHaveLength(1);
});

it('체험은 사용자가 시작하고 한 번만, 7일과 연결권 한 장을 준다 (컨셉 v2 5.4)', () => {
  vi.useFakeTimers();
  state().loadScenario('firstRun');
  const before = state().tickets.length;
  expect(state().startTrial()).toBe(true);
  expect(state().trialEndsAt).toBe(Date.now() + week);
  expect(state().tickets).toHaveLength(before + 1);
  expect(state().tickets.at(-1)!.kind).toBe('free');
  expect(state().startTrial()).toBe(false);
  vi.advanceTimersByTime(week - 24 * 3_600_000);
  state().refreshTrialAccess();
  state().refreshTrialAccess();
  expect(state().galpiMessages.filter(m => m.id === 'trial-followup')).toHaveLength(1);
  expect(state().galpiChatAccess).toBe('trial');
  vi.advanceTimersByTime(24 * 3_600_000);
  state().refreshTrialAccess();
  expect(state().galpiChatAccess).toBe('expired');
  expect(state().startTrial()).toBe(false);
});

it('작성 중 만료되면 초안을 보존하고 구독 후 직접 보낸다', () => {
  vi.useFakeTimers();
  state().loadScenario('firstRun');
  state().startFirstRun();
  state().startTrial();
  state().sendToGalpi('첫 인사');
  state().setGalpiDraft('나중에 보내고 싶은 이야기');
  // 인터뷰 질문에는 무료로도 답할 수 있으니(컨셉 v2 5.2) 인터뷰를 마친 뒤로 본다
  useAppStore.setState({ interview: { step: 12, completed: true } });
  vi.advanceTimersByTime(week);
  state().sendToGalpi(state().galpiDraft);
  expect(state().galpiChatAccess).toBe('expired');
  expect(state().membershipNoticeShown).toBe(true);
  expect(state().galpiDraft).toBe('나중에 보내고 싶은 이야기');
  useAppStore.setState({ galpiChatAccess: 'member', trialEndsAt: null });
  expect(state().galpiMessages.filter(m => m.from === 'me')).toHaveLength(1);
  state().sendToGalpi(state().galpiDraft);
  expect(state().galpiMessages.filter(m => m.from === 'me')).toHaveLength(2);
  expect(state().galpiDraft).toBe('');
});

it('같은 시각에 온 답장 중 화면에 보인 답장만 읽고 다음 미확인 위치를 찾는다', () => {
  state().loadScenario('firstRun');
  const at = new Date().toISOString();
  useAppStore.setState({ galpiMessages: ['A', 'B', 'C'].map(id => ({ id, text: id, from: 'galpi', kind: 'text', at })) });
  state().markGalpiRead(['A', 'unknown']);
  expect(buildChatList(state()).galpi.unreadCount).toBe(2);
  expect(unreadGalpiMessages(state())[0].id).toBe('B');
  state().markGalpiRead(['C']);
  state().markGalpiRead(['A', 'C']);
  expect(unreadGalpiMessages(state()).map(m => m.id)).toEqual(['B']);
  expect(isRowInView({ y: 15, height: 40 }, 52, 260)).toBe(false);
  expect(isRowInView({ y: 45, height: 35 }, 52, 260)).toBe(true);
  expect(isRowInView({ y: 255, height: 50 }, 52, 260)).toBe(false);
});

it('첫 홈 인사부터 시작해 지역을 확인하면 첫 편지를 자동으로 기다린다', () => {
  state().loadScenario('firstRun');
  state().startFirstRun();
  for (const _question of INTERVIEW_QUESTIONS) state().sendToGalpi('저는 같이 산책하는 걸 좋아해요.');
  const card = state().galpiMessages.find(message => message.kind === 'meetingAreaCheck');
  expect(card).toBeDefined();
  expect(state().galpiMessages.some(message => message.kind === 'firstIntroReady')).toBe(false);
  state().confirmMeetingAreas(card!.id, ['서울 마포구']);
  state().confirmMeetingAreas(card!.id, ['서울 마포구']);
  expect(state().galpiMessages.filter(message => message.kind === 'firstIntroReady')).toHaveLength(1);
  expect(state().introductionRequest?.kind).toBe('first');
});

it('체험 권유 카드에서 시작하면 체험이 열리고, 거절해 쉬는 중엔 체험 끝 안내가 사실만 남는다 (컨셉 v2 5.2·5.4)', () => {
  vi.useFakeTimers();
  state().loadScenario('firstRun');
  useAppStore.setState({ galpiMessages: [...state().galpiMessages,
    { id: 'offer', kind: 'subscriptionOffer', from: 'galpi', offer: 'trial', at: new Date().toISOString() }] });
  state().answerSubscriptionOffer('offer', 'accepted');
  expect(state().trialEndsAt).toBe(Date.now() + week);
  expect(state().pitchRestUntil).toBeNull();

  useAppStore.setState({ pitchRestUntil: Date.now() + week * 2 });
  vi.advanceTimersByTime(week - 24 * 3_600_000);
  state().refreshTrialAccess();
  expect(state().galpiMessages.find(m => m.id === 'trial-followup')?.kind).toBe('text');
});

it('쉬는 기간이 아니면 체험 끝 안내는 거절할 수 있는 권유 카드로 온다', () => {
  vi.useFakeTimers();
  state().loadScenario('firstRun');
  state().startTrial();
  vi.advanceTimersByTime(week - 24 * 3_600_000);
  state().refreshTrialAccess();
  expect(state().galpiMessages.find(m => m.id === 'trial-followup')).toMatchObject({ kind: 'subscriptionOffer', offer: 'continue' });
  state().answerSubscriptionOffer('trial-followup', 'mute');
  expect(state().pitchRestUntil).toBe(Date.now() + 30 * 24 * 3_600_000);
});

it('편지 없이 오래 기다린 구독자에게 갈피가 한 번 알리고 멤버십을 7일 늘린다 (컨셉 v2 3.5)', () => {
  state().loadScenario('longWait');
  const before = state().shopLedger.membership!;
  state().openGalpiChat();
  state().openGalpiChat();
  const notes = state().galpiMessages.filter(m => m.kind === 'waitingNote');
  expect(notes).toHaveLength(1);
  expect(notes[0]).toHaveProperty('rewardUntil');
  expect(state().shopLedger.membership!.waitRewards).toHaveLength(1);
  expect(before.waitRewards).toBeUndefined();
});

it('소개를 스스로 멈춘 기간을 기록한다', () => {
  state().loadScenario('waiting');
  state().setSetting('pauseLetters', true);
  expect(state().letterPauses.at(-1)?.to).toBeUndefined();
  state().setSetting('pauseLetters', false);
  expect(state().letterPauses.at(-1)?.to).toBeDefined();
});

it('소개가 열리기 전에는 체험·소개 요청이 멈추고, 100%가 되면 열리며 준비된 사람은 첫 소개를 기다린다 (컨셉 v2 8장)', () => {
  state().loadScenario('gathering');
  expect(state().startTrial()).toBe(false);
  expect(state().requestNextIntroduction()).toBe(false);
  state().setMockLaunchProgress(76);
  expect(state().galpiMessages.at(-1)).toMatchObject({ kind: 'text' });
  state().setMockLaunchProgress(100);
  expect(state().launch.openedAt).not.toBeNull();
  expect(state().galpiMessages.some(m => m.kind === 'firstIntroReady')).toBe(true);
  expect(state().introductionRequest?.kind).toBe('first');
});
