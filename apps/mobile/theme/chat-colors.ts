import { COLORS } from './tokens';

export interface ChatColors {
  background: string;
  incoming: string;
  incomingText: string;
  outgoing: string;
  outgoingText: string;
}

export interface NoticeColors {
  background: string;
  text: string;
  icon: string;
  active: string;
  inactive: string;
}

export const LIGHT_NOTICE: NoticeColors = {
  background: COLORS.bg, text: COLORS.sub, icon: '#525252', active: '#484848', inactive: '#BDBDBD',
};

export const NIGHT_NOTICE: NoticeColors = {
  background: '#3D5262', text: '#C0CFD8', icon: '#EEEEEE', active: '#FFFFFF', inactive: '#909090',
};

export const CHAT_THEMES = [
  { id: 'slate', label: '블루 그레이',
    ui: { ...COLORS, bg: '#F5F8FA', ink: '#263A48', sub: '#435865', fill: '#E5EDF1', line: '#BFCDD5' },
    notice: NIGHT_NOTICE, colors: {
    background: COLORS.chatBg, incoming: COLORS.bg, incomingText: '#233541',
    outgoing: '#F5EBD8', outgoingText: '#3B362B',
  } },
  { id: 'mono', label: '모노톤', ui: COLORS, notice: LIGHT_NOTICE, colors: {
    background: COLORS.fill, incoming: COLORS.bg, incomingText: COLORS.ink,
    outgoing: COLORS.ink, outgoingText: COLORS.onInk,
  } },
  { id: 'peach', label: '피치 코랄', ui: COLORS, notice: LIGHT_NOTICE, colors: {
    background: '#F6F3F1', incoming: COLORS.bg, incomingText: COLORS.ink,
    outgoing: '#F3D7CB', outgoingText: '#382B25',
  } },
] as const;

export type ChatTheme = typeof CHAT_THEMES[number];
export const DEFAULT_CHAT_THEME = CHAT_THEMES[0];

export function resolveChatTheme(id: string | null | undefined): ChatTheme {
  return CHAT_THEMES.find(theme => theme.id === id) ?? DEFAULT_CHAT_THEME;
}
