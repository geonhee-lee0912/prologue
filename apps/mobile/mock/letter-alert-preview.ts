import { nextPreviewLetter, SCENARIOS } from './scenarios';
import { addDays } from '../domain/time';
import type { AppState, GalpiMessage } from '../domain/types';

// 기기 프레임 전용 가상 수신자. 실제 알림에는 수신자 식별자를 포함하지 않는다.
export const previewRecipient = 'preview-letter-recipient';

export function letterAlertPreview(now: Date): AppState {
  const previous = SCENARIOS.letterOne(addDays(now, -9));
  const received = { ...previous, ...nextPreviewLetter(previous, now, false) };
  return { ...received,
    galpiMessages: received.galpiMessages.map((m): GalpiMessage => m.kind === 'letter' ? { ...m, receivedFor: previewRecipient } : m),
  };
}
