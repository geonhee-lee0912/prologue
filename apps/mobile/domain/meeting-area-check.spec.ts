import { afterEach, expect, it } from 'vitest';
import { useAppStore } from '../state/app-store';
import { buildChatList } from './chat-list';
import { emptyProfile } from './signup-profile';

const state = useAppStore.getState;
afterEach(() => state().loadScenario('firstRun'));

it('다른 이야기를 이어가도 홈에서 미확인 카드로 돌아갈 수 있다', () => {
  state().loadScenario('meetingAreaCheck');
  state().sendToGalpi('다른 이야기도 있어요.');
  state().openGalpiChat();
  expect(buildChatList(state()).galpi).toMatchObject({ event: 'choice', focusMessageId: 'area-check' });
});

it('무료로 확인하면 첫 소개 대기가 시작되고 완료 카드와 후속 대화는 한 번만 생긴다', () => {
  state().loadScenario('meetingAreaCheck');
  state().saveSignupProfile({ ...emptyProfile, area: '서울 중구' });
  useAppStore.setState({ trialEndsAt: null, galpiMessages: state().galpiMessages.filter(m => m.from !== 'me') });
  state().confirmMeetingAreas('area-check', []);
  expect(buildChatList(state()).galpi.focusMessageId).toBe('area-check');
  const count = state().galpiMessages.length;
  state().confirmMeetingAreas('area-check', ['서울 종로구']);
  state().confirmMeetingAreas('area-check', ['서울 강남구']);
  expect(state().galpiMessages).toHaveLength(count + 2);
  expect(state().galpiMessages.find(m => m.id === 'area-check')).toMatchObject({ areas: ['서울 종로구'], confirmed: true });
  expect(state().galpiMessages.slice(-2).map(m => m.kind)).toEqual(['firstIntroReady', 'text']);
  expect(state().introductionRequest?.kind).toBe('first');
  expect(state().signupProfile).toMatchObject({ area: '서울 중구', meetingAreas: ['서울 종로구'] });
  expect(state().trialEndsAt).toBeNull();
  expect(buildChatList(state()).galpi.preview).toBe('첫 편지를 기다리고 있어요');
});

it('체험과 알림이 꺼져도 확인한 뒤 기다리며, 홈에서 완료 카드를 읽으면 최근 대화로 돌아간다', () => {
  state().loadScenario('meetingAreaCheck');
  useAppStore.setState({ galpiChatAccess: 'expired', trialEndsAt: Date.now() - 1 });
  state().setLetterAlertsEnabled(false);
  state().confirmMeetingAreas('area-check', ['서울 마포구']);
  const ready = buildChatList(state()).galpi;
  expect(ready).toMatchObject({ preview: '첫 편지를 기다리고 있어요' });
  expect(ready.event).toBeUndefined();
  expect(state().introductionRequest?.kind).toBe('first');
  state().setSetting('pauseLetters', true);
  expect(buildChatList(state()).galpi.preview).toBe('지금은 소개를 쉬고 있어요');
  expect(state().introductionRequest).toBeNull();
  state().setSetting('pauseLetters', false);
  state().markGalpiRead([ready.focusMessageId!]);
  const last = state().galpiMessages.at(-1);
  if (last?.kind !== 'text') throw new Error('후속 대화 없음');
  expect(buildChatList(state()).galpi.preview).toBe(last.text);
  state().deliverRequestedIntroduction(state().introductionRequest!.id, null);
  expect(buildChatList(state()).galpi.event).toBe('letter');
});
