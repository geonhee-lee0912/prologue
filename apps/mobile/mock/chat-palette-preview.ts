import { COLORS } from '../theme/tokens';
import { DEFAULT_CHAT_THEME, LIGHT_NOTICE, NIGHT_NOTICE, type ChatColors, type NoticeColors } from '../theme/chat-colors';
import type { Theme } from '../theme/use-theme';

type ChatPalettePreview = { bubbles: ChatColors; ui: Theme; notice: NoticeColors; ruling?: string };

const denimIvory = { bubbles: DEFAULT_CHAT_THEME.colors, ui: DEFAULT_CHAT_THEME.ui, notice: DEFAULT_CHAT_THEME.notice };

const denim: ChatPalettePreview = {
  bubbles: {
    ...denimIvory.bubbles,
    outgoing: '#49677C', outgoingText: '#FFFFFF',
  },
  ui: denimIvory.ui,
  notice: { ...LIGHT_NOTICE, background: '#B8CBD6', text: denimIvory.ui.sub },
};

const ivoryBubble = { outgoing: denimIvory.bubbles.outgoing, outgoingText: denimIvory.bubbles.outgoingText };
const nightUi = {
  ...COLORS, bg: '#304350', ink: '#F1F5F8', onInk: '#263541', sub: '#C0CFD8',
  fill: '#3C5261', line: '#516979', mark: '#F2A082', onMark: '#38251F',
};

// 갈피 대화방 디자인 비교용. 대화방 설정의 테마 목록과 저장값에는 포함하지 않는다.
const variants: Record<string, ChatPalettePreview | undefined> = {
  mist: {
    bubbles: {
      background: '#F1F5F7', incoming: '#FFFFFF', incomingText: '#23323D',
      outgoing: '#D2E2EB', outgoingText: '#203644',
    },
    ui: { ...COLORS, bg: '#FFFFFF', ink: '#23323D', sub: '#52616B', fill: '#EDF2F5', line: '#D4DEE4' },
    notice: { ...LIGHT_NOTICE, background: '#E0E9EF', text: '#52616B' },
  },
  denim,
  'denim-ivory': denimIvory,
  'denim-ivory-white': { ...denimIvory, notice: { ...LIGHT_NOTICE, text: denimIvory.ui.sub } },
  'denim-ivory-night': denimIvory,
  dusk: {
    bubbles: {
      background: '#263541', incoming: '#394F5E', incomingText: '#F4F7F9',
      outgoing: '#BCD1DE', outgoingText: '#1D303D',
    },
    ui: nightUi,
    notice: NIGHT_NOTICE,
  },
  sky: {
    bubbles: {
      background: '#B4C9D5', incoming: '#FFFFFF', incomingText: '#22323B',
      ...ivoryBubble,
    },
    ui: { ...COLORS, bg: '#F8FAFB', ink: '#283B47', sub: '#3D5361', fill: '#E9EFF2', line: '#C9D6DD' },
    notice: { ...LIGHT_NOTICE, background: '#D4E1E8', text: '#3D5361' },
  },
  ink: {
    bubbles: {
      background: '#FAFBFC', incoming: '#E9EEF2', incomingText: '#273540',
      outgoing: '#365D7B', outgoingText: '#FFFFFF',
    },
    ui: { ...COLORS, ink: '#243543', sub: '#475B68', fill: '#F1F4F6', line: '#D8E1E7' },
    notice: { ...LIGHT_NOTICE, background: '#D8E5EE', text: '#475B68' },
  },
  stationery: { ...denim, ruling: '#C2D2DC' },
};

export function chatPalettePreview(key?: string) {
  return key && Object.hasOwn(variants, key) ? variants[key] : undefined;
}
