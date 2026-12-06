import { afterEach, expect, it, vi } from 'vitest';
import { useAppStore } from '../state/app-store';
import { remainingIntroductions, savedCriteria } from './introduction-criteria';
import { emptyProfile } from './signup-profile';

const store = useAppStore.getState;
const remaining = () => remainingIntroductions(store().letters, new Date(), store().galpiChatAccess === 'member');
afterEach(() => { vi.useRealTimers(); store().loadScenario('firstRun'); });

it('요청·중복 클릭·취소는 당일 횟수를 쓰지 않고, 이전 요청의 늦은 응답은 무시한다', () => {
  store().loadScenario('trialEnded');
  expect(store().requestNextIntroduction()).toBe(true);
  const abandoned = store().introductionRequest!.id;
  expect(store().requestNextIntroduction()).toBe(false);
  expect(remaining()).toBe(1);
  store().cancelIntroductionRequest();
  expect(store().requestNextIntroduction()).toBe(true);
  const active = store().introductionRequest!.id;
  store().deliverRequestedIntroduction(abandoned);
  expect(store().letters).toHaveLength(0);
  store().deliverRequestedIntroduction(active);
  store().deliverRequestedIntroduction(active);
  store().cancelIntroductionRequest();
  expect(store().introductionRequest).toBeNull();
  expect(store().letters).toHaveLength(1);
  expect(remaining()).toBe(0);
  expect(store().requestNextIntroduction()).toBe(false);
});

it('23시대에 요청해도 실제 도착한 날에 계산하고, 하루 1통은 구독 여부와 관계없다', () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date(2026, 10, 29, 23, 59));
  store().loadScenario('trialEnded');
  store().requestNextIntroduction();
  const request = store().introductionRequest!;
  vi.setSystemTime(new Date(2026, 10, 30, 0, 1));
  store().deliverRequestedIntroduction(request.id);
  const [letter] = store().letters;
  expect(new Date(letter.sentAt).getDate()).toBe(30);
  expect(remaining()).toBe(0);
  useAppStore.setState({ galpiChatAccess: 'member' });
  expect(remaining()).toBe(0);
  vi.setSystemTime(new Date(2026, 11, 1, 9, 0));
  expect(remaining()).toBe(1);
});

it('쉬기 전 대기 요청을 중단하고, 이미 받은 편지는 원래 기한과 응답을 유지한다', () => {
  store().loadScenario('trialEnded');
  store().requestNextIntroduction();
  const pending = store().introductionRequest!;
  store().setSetting('pauseLetters', true);
  expect(store().introductionRequest).toBeNull();
  store().deliverRequestedIntroduction(pending.id);
  expect(store().letters).toHaveLength(0);
  expect(store().requestNextIntroduction()).toBe(false);
  store().setSetting('pauseLetters', false);
  store().requestNextIntroduction();
  store().deliverRequestedIntroduction(store().introductionRequest!.id);
  const [delivered] = store().letters;
  store().setSetting('pauseLetters', true);
  store().allowProfileSharing(delivered.id);
  expect(store().letters[0]).toMatchObject({ status: 'sharingRequested', expiresAt: delivered.expiresAt });
});

it('체험 종료 후에도 확인한 기준을 바꿔 보류 중인 다음 소개에 적용한다', () => {
  store().loadScenario('trialEnded');
  const expiresAt = store().trialEndsAt;
  store().saveIntroductionCriteria({ ...emptyProfile, targetGender: '남성', minAge: '50', maxAge: '60', meetingAreas: ['서울 성동구'] });
  store().requestNextIntroduction();
  const request = store().introductionRequest!;
  store().deliverRequestedIntroduction(request.id);
  expect(store().introductionRequest).toEqual(request);
  expect(remaining()).toBe(1);
  store().saveIntroductionCriteria({ ...savedCriteria(store()), minAge: '33', maxAge: '35' });
  store().saveSignupProfile({ ...emptyProfile, area: '서울 중구' });
  expect(store().signupProfile).toMatchObject({ area: '서울 중구', minAge: '33', meetingAreas: ['서울 성동구'] });
  store().deliverRequestedIntroduction(request.id);
  expect(Object.values(store().letters[0].profiles)[0].age).toBe(33);
  expect(store().galpiChatAccess).toBe('expired');
  expect(store().trialEndsAt).toBe(expiresAt);
});
