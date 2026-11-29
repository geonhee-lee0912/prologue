import { describe, expect, it } from 'vitest';
import { SCENARIOS } from '../mock/scenarios';
import { answerLetter, recordSharingConsent, simulatePartnerDecision } from './actions';
import { unreadGalpiMessages, visibleGalpiMessages } from './galpi-read';
import { letterCardView, letterStampPhoto, revealedProfile } from './letters';
import { ticketStatus } from './ticket-wallet';

let seq = 0;
const ctx = { now: new Date(), newId: () => 'event-' + ++seq };
function starting() {
  const state = SCENARIOS.letterOne(ctx.now);
  return recordSharingConsent(state, state.letters[0].id, 'me', ctx);
}
describe('상대의 응답을 현재 소개에 반영', () => {
  it('공개 동의와 대화 수락은 별개의 결정이고 한 번만 연결된다', () => {
    const initial = starting();
    const id = initial.letters[0].id;
    const shared = simulatePartnerDecision(initial, id, 'agree', ctx);
    expect(shared.letters[0].status).toBe('profileOpen');
    expect(shared.connections).toHaveLength(0);
    expect(simulatePartnerDecision(shared, id, 'agree', ctx)).toBe(shared);
    const accept = answerLetter(shared, id, 'accept', ctx, { ticketId: shared.tickets[0].id });
    const connected = simulatePartnerDecision(accept, id, 'agree', ctx);
    expect(connected.connections).toHaveLength(1);
    expect(simulatePartnerDecision(connected, id, 'decline', ctx)).toBe(connected);
  });

  it.each(['decline', 'expire'] as const)('%s 후에도 예전 카드에서 종료 사유만 남고 보류한 권이 복원된다', choice => {
    const initial = starting();
    const id = initial.letters[0].id;
    const shared = simulatePartnerDecision(initial, id, 'agree', ctx);
    const ticket = shared.tickets[0];
    const pending = answerLetter(shared, id, 'accept', ctx, { ticketId: ticket.id });
    const closed = simulatePartnerDecision(pending, id, choice, ctx);
    const letter = closed.letters[0];
    expect(letterCardView(letter, ctx.now, false)).toEqual({ kind: 'line', text: choice === 'decline'
      ? '상대가 이번 소개를 넘겼어요.' : '응답 기한이 지나 이번 소개가 끝났어요.' });
    expect(ticketStatus(ticket, closed.letters, closed.connections, ctx.now)).toBe('restored');
    expect(revealedProfile(letter)).toBeNull();
    expect(letterStampPhoto(letter, ctx.now)).toBeNull();
    const hidden = (m: typeof closed.galpiMessages[number]) => m.kind === 'profileShared' || (m.kind === 'text' && !!m.followsLetterId);
    expect(visibleGalpiMessages(closed).some(hidden)).toBe(false);
    expect(unreadGalpiMessages(closed).some(hidden)).toBe(false);
    expect(simulatePartnerDecision(closed, id, 'agree', ctx)).toBe(closed);
  });
});
