import { createContext, useContext } from 'react';
import { COLORS } from './tokens';

export type Theme = { [K in keyof typeof COLORS]: K extends 'room' ? typeof COLORS[K] : string };
export const ThemeContext = createContext<Theme>(COLORS);

/** 앱 공통 색상. 대화방에서 고르는 색상은 chat-colors에서 관리한다. */
export function useTheme(): Theme {
  return useContext(ThemeContext);
}
