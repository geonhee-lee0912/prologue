import { expect, it, vi } from 'vitest';
import { resetAccountState, useAppStore } from '../state/app-store';

vi.mock('react-native', () => ({ Platform: { OS: 'ios' } }));
vi.mock('expo-secure-store', () => ({ getItemAsync: async () => null, setItemAsync: async () => {}, deleteItemAsync: async () => {} }));

const memory = (id: string) => ({ id, page: 'now' as const, pageTitle: '요즘의 나', text: id });

it('removes only the forgotten memory', () => {
  useAppStore.getState().setGalpiMemories([memory('a'), memory('b')]);
  useAppStore.getState().removeGalpiMemory('a');
  expect(useAppStore.getState().galpiMemories?.map(m => m.id)).toEqual(['b']);
});

it('forgets the memories on an account change', () => {
  useAppStore.getState().setGalpiMemories([memory('a')]);
  resetAccountState();
  expect(useAppStore.getState().galpiMemories).toBeNull();
});
