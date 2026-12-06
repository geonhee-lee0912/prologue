import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
import { create } from 'zustand';
import { DEFAULT_CHAT_THEME, resolveChatTheme, type ChatTheme } from '../theme/chat-colors';

const key = 'prologue.chatTheme';
export const useChatTheme = create<{ theme: ChatTheme }>(() => ({ theme: DEFAULT_CHAT_THEME }));

export function loadChatTheme(previewId?: string | null) {
  try {
    const id = previewId ?? (Platform.OS === 'web' ? window.localStorage.getItem(key) : SecureStore.getItem(key));
    useChatTheme.setState({ theme: resolveChatTheme(id) });
  } catch {
    useChatTheme.setState({ theme: DEFAULT_CHAT_THEME });
  }
}

export function saveChatTheme(theme: ChatTheme) {
  if (Platform.OS === 'web') window.localStorage.setItem(key, theme.id);
  else SecureStore.setItem(key, theme.id);
  useChatTheme.setState({ theme });
}
