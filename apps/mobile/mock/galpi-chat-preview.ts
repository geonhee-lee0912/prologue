/** 갈피 대화방 시안 — 버튼 답·건너뛰기·입력 상태·태엽 (에이전트 설계 7.3·8·9·12장). 서버와 같은 모양의 말을 놓는다 */
import { GALPI_COPY, quickReplyOptions, type GalpiInputState, type GalpiQuickReplyDto, type QuickReplySpec } from '@prologue/shared';
import type { GalpiMessage } from '../domain/types';
import type { AppStore } from '../state/app-store';
import { SCENARIOS } from './scenarios';

export const GALPI_CHAT_PREVIEWS = ['galpi-choice', 'galpi-choice-answered', 'galpi-condition', 'galpi-practical', 'galpi-speech',
  'galpi-pitch', 'galpi-reply-only', 'galpi-writing',
  // 선택지 모양 시안 — 장면은 galpi-choice 와 같고 버튼 모양만 다르다
  'galpi-choice-look-list', 'galpi-choice-look-attached', 'galpi-choice-look-grid', 'galpi-choice-look-dock',
  'galpi-choice-look-list-card', 'galpi-choice-look-list-radio', 'galpi-choice-look-list-outline', 'galpi-choice-look-list-mine'] as const;
export type GalpiChatPreview = typeof GALPI_CHAT_PREVIEWS[number];
export const isGalpiChatPreview = (key: string | null): key is GalpiChatPreview => (GALPI_CHAT_PREVIEWS as readonly string[]).includes(key ?? '');

const buttons = (spec: QuickReplySpec, answeredKey: string | null = null): GalpiQuickReplyDto =>
  ({ type: spec.type, ...(spec.fact ? { fact: spec.fact } : {}), options: quickReplyOptions(spec), answeredKey });
const weekend: QuickReplySpec = { type: 'choice', options: [
  { key: 'c1', label: '집에서 푹 쉬어요' }, { key: 'c2', label: '밖으로 나가요' }, { key: 'c3', label: '그때그때 달라요' },
] };

export function galpiChatPreview(key: GalpiChatPreview, now: Date): Partial<AppStore> {
  const base = SCENARIOS.waiting(now);
  let n = 0;
  const at = () => new Date(+now - 60_000 + (n += 1) * 1000).toISOString();
  const galpi = (text: string, quickReply?: GalpiQuickReplyDto): GalpiMessage =>
    ({ id: `pv-${n + 1}`, kind: 'text', from: 'galpi', text, at: at(), ...(quickReply ? { quickReply } : {}) });
  const me = (text: string): GalpiMessage => ({ id: `pv-${n + 1}`, kind: 'text', from: 'me', text, at: at() });
  // 앞선 대화의 id 는 바꾼다 — 화면이 처음 열릴 때 기억한 '안 읽은 첫 말'과 겹치면 그 말로 스크롤한다
  const earlier = base.galpiMessages.filter(m => m.kind === 'text').map(m => ({ ...m, id: `pv-earlier-${m.id}` }));
  const choice = () => [me('오늘은 좀 일찍 끝났어'), galpi('일찍 끝난 날은 괜히 기분 좋죠. 쉬는 날엔 주로 어떻게 보내요?', buttons(weekend))];
  const today: Record<GalpiChatPreview, GalpiMessage[]> = {
    'galpi-choice': [me('오늘은 좀 일찍 끝났어'), galpi('일찍 끝난 날은 괜히 기분 좋죠. 쉬는 날엔 주로 어떻게 보내요?', buttons(weekend))],
    'galpi-choice-look-list': choice(), 'galpi-choice-look-attached': choice(), 'galpi-choice-look-grid': choice(), 'galpi-choice-look-dock': choice(),
    'galpi-choice-look-list-card': choice(), 'galpi-choice-look-list-radio': choice(), 'galpi-choice-look-list-outline': choice(),
    'galpi-choice-look-list-mine': choice(),
    'galpi-choice-answered': [me('오늘은 좀 일찍 끝났어'), galpi('일찍 끝난 날은 괜히 기분 좋죠. 쉬는 날엔 주로 어떻게 보내요?', buttons(weekend, 'c2')),
      me('밖으로 나가요'), galpi('결국 나가는 쪽이구나 😄 주로 어디로 나가요?')],
    'galpi-condition': [me('회사 일이 요즘 재밌어'), galpi('재밌다니 다행이에요. 어떤 일이 제일 재밌어요?'), me('새 서비스 만드는 거'),
      galpi(GALPI_COPY.conditionAsk.company, buttons({ type: 'condition_permission', fact: 'company' }))],
    'galpi-practical': [me('어제 친구들이랑 늦게까지 있었어'), galpi('재밌었겠다. 그런 자리에서 담배는 피우는 편이에요?', buttons({ type: 'practical', fact: 'smoking' }))],
    'galpi-speech': [me('ㅋㅋ 맞아 그랬어'), galpi(GALPI_COPY.speechOffer, buttons({ type: 'speech_level' }))],
    'galpi-pitch': [me('그래서 결국 다음 주에 다시 가기로 했어'), galpi('다음 주가 기다려지겠네요. 다녀오면 이야기 들려줘요.'),
      galpi(GALPI_COPY.dailyLimitClose), galpi(GALPI_COPY.limitPitch, buttons({ type: 'membership_pitch' }))],
    'galpi-reply-only': [galpi('오늘 점심은 뭐 먹었어요? 저는 서고 정리하다 보니 벌써 오후네요.')],
    'galpi-writing': [galpi('요즘 걷는 길 중에 제일 좋아하는 데가 있어요?'), me('집 앞 천변길! 밤에 걸으면 조용해서 좋아')],
  };
  const input: GalpiInputState = key === 'galpi-pitch' ? 'closed' : key === 'galpi-reply-only' ? 'reply_only' : 'free';
  // 입력 상태가 갈리는 무료 사용자의 장면만 무료로 둔다 — 나머지는 체험 끝 안내가 화면을 가리지 않게
  const free = key === 'galpi-pitch' || key === 'galpi-reply-only';
  return { ...base, galpiMessages: [...earlier, ...today[key]], galpiLastReadAt: now.toISOString(), galpiInput: input,
    galpiChatAccess: free ? 'expired' : 'member', trialEndsAt: null, galpiDraft: '', failedGalpiReplies: [] };
}
