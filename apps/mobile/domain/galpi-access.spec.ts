import { afterEach, expect, it, vi } from 'vitest';
import { POLICY } from '@prologue/shared/policy';
import { useAppStore } from '../state/app-store';
import { galpiChatMode } from './galpi-access';

const state = useAppStore.getState;
const mine = () => state().galpiMessages.filter(m => m.from === 'me');
afterEach(() => {
  vi.useRealTimers();
  state().loadScenario('firstRun');
});

it('무료는 인터뷰 질문에 답할 수 있고, 긴 답은 상한까지만 보낸다 (컨셉 v2 5.2)', () => {
  state().loadScenario('firstRun');
  state().startFirstRun();
  expect(galpiChatMode(state(), new Date())).toBe('answer');
  state().sendToGalpi('가'.repeat(POLICY.galpi.freeAnswerMaxChars + 50));
  const last = mine().at(-1)!;
  expect(last.kind === 'text' ? last.text : '').toHaveLength(POLICY.galpi.freeAnswerMaxChars);
});

it('무료는 갈피가 묻지 않을 때 먼저 말을 걸 수 없고, 갈피가 물은 말에는 한 번 답한다', () => {
  state().loadScenario('trialEnded');
  useAppStore.setState({ interview: { step: 12, completed: true }, askingMeetingFeedback: null,
    galpiMessages: [{ id: 'q', kind: 'text', from: 'galpi', text: '요즘 어때요?', at: new Date().toISOString(), asks: true }] });
  expect(galpiChatMode(state(), new Date())).toBe('answer');
  state().sendToGalpi('잘 지내요');
  expect(mine()).toHaveLength(1);
  const reply = state().galpiMessages.at(-1)!;
  expect(reply.kind === 'text' && reply.text.includes('?')).toBe(false);
  expect(galpiChatMode(state(), new Date())).toBe('listen');
  state().sendToGalpi('한 마디 더');
  expect(mine()).toHaveLength(1);
  expect(state().membershipNoticeShown).toBe(true);
});

it('체험 시작 전에도 무료와 같고, 체험·멤버십 중에는 언제든 말을 건다', () => {
  state().loadScenario('firstRun');
  useAppStore.setState({ interview: { step: 12, completed: true }, galpiMessages: [] });
  expect(galpiChatMode(state(), new Date())).toBe('listen');
  state().startTrial();
  expect(galpiChatMode(state(), new Date())).toBe('open');
  useAppStore.setState({ galpiChatAccess: 'member' });
  expect(galpiChatMode(state(), new Date())).toBe('open');
});
