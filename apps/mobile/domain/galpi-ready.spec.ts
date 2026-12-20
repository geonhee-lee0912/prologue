import { expect, it, vi } from 'vitest';
import { resetAccountState, useAppStore } from '../state/app-store';

vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-secure-store', () => ({ getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {} }));

// 소개 준비 연결 설계 — 서버가 준비 끝이라고 하면 이야기 마침만 켠다. 소개 엔진이 없어 소개 요청(예시 편지)은 만들지 않는다
it('setIntroReady(true) 는 이야기 마침만 켜고 소개 요청은 만들지 않는다', () => {
  resetAccountState();
  const before = useAppStore.getState().galpiMessages.length;
  useAppStore.getState().setIntroReady(true);
  const s = useAppStore.getState();
  expect(s.interview.completed).toBe(true);
  expect(s.introductionRequest).toBeNull();
  expect(s.galpiMessages).toHaveLength(before);
});

it('setIntroReady(false) 는 아무것도 바꾸지 않는다', () => {
  resetAccountState();
  const before = useAppStore.getState();
  useAppStore.getState().setIntroReady(false);
  expect(useAppStore.getState()).toBe(before);
});

it('계정이 바뀌면 다시 꺼진다', () => {
  useAppStore.getState().setIntroReady(true);
  resetAccountState();
  expect(useAppStore.getState().interview.completed).toBe(false);
});
