import { POLICY } from '@prologue/shared/policy';
import { describe, expect, it } from 'vitest';
import { emptyState } from './fixtures';
import { firstMeetingMessages, INTERVIEW_QUESTIONS, replyToUser } from './galpi-script';
import type { AppState, GalpiMessage } from './types';

let n = 0;
const ctx = { now: new Date(2026, 9, 11, 9, 0), newId: () => `id-${(n += 1)}` };
const texts = (ms: GalpiMessage[]) => ms.flatMap((m) => (m.kind === 'text' ? [m.text] : []));
const interviewing = (step: number): AppState => ({ ...emptyState(), interview: { step, completed: false } });

describe('갈피 대본', () => {
  it('인터뷰 질문 수는 완주 기준과 같다', () => {
    expect(INTERVIEW_QUESTIONS).toHaveLength(POLICY.interview.minTurns);
  });

  it('첫 만남 — 자기소개, 서고 규칙, 첫 질문', () => {
    const ms = texts(firstMeetingMessages(ctx));
    expect(ms[0]).toContain('갈피예요');
    expect(ms.some((t) => t.includes('다른 사용자에게는 보여주지 않아요'))).toBe(true);
    // AI 처리·신고 시 열람·설명 요청 응대가 있으니 "누구에게도", "저만"이라고 약속하지 않는다 (CLAUDE.md 10.2c·10.2d)
    expect(ms.some((t) => t.includes('누구에게도') || t.includes('저만 읽어요'))).toBe(false);
    expect(ms).toHaveLength(1);
    expect(ms[0].endsWith(INTERVIEW_QUESTIONS[0])).toBe(true);
    // 손 흔드는 표정이 먼저 온다(서버의 첫 만남과 같다). 일하지 않는 사람도 답할 수 있게 묻는다
    expect(firstMeetingMessages(ctx)[0]).toMatchObject({ kind: 'emoticon', expression: 'wave' });
    expect(ms[0]).not.toContain('퇴근');
  });

  it('답하면 받아 주고 다음 질문 하나만', () => {
    const r = replyToUser(interviewing(0), { skipped: false }, ctx);
    expect(r.interview).toEqual({ step: 1, completed: false });
    expect(texts(r.replies)).toHaveLength(2);
    expect(texts(r.replies)[1]).toBe(INTERVIEW_QUESTIONS[1]);
  });

  it('넘기면 이유를 묻지 않고 다른 이야기로', () => {
    const r = replyToUser(interviewing(2), { skipped: true }, ctx);
    expect(texts(r.replies)[0]).toBe('괜찮아요. 다른 이야기로 가 볼게요.');
    expect(texts(r.replies)[1]).toBe(INTERVIEW_QUESTIONS[3]);
  });

  it('네 번째, 여덟 번째, 마지막 답에서 책장에 장이 꽂힌다', () => {
    expect(replyToUser(interviewing(3), { skipped: false }, ctx).newChapters[0].title).toBe('첫 장 — 요즘의 나');
    expect(replyToUser(interviewing(7), { skipped: false }, ctx).newChapters[0].title).toBe(
      '두 번째 장 — 나를 둘러싼 사람들',
    );
    expect(replyToUser(interviewing(4), { skipped: false }, ctx).newChapters).toHaveLength(0);
  });

  it('마지막 답이면 만남 지역 확인 카드와 후속 안내가 이어진다', () => {
    const r = replyToUser(interviewing(INTERVIEW_QUESTIONS.length - 1), { skipped: false }, ctx);
    expect(r.interview.completed).toBe(true);
    expect(r.replies.some((m) => m.kind === 'emoticon' && m.expression === 'proud')).toBe(true);
    expect(r.replies.at(-2)).toMatchObject({ kind: 'meetingAreaCheck', confirmed: false, areas: [] });
    expect(r.replies.at(-1)).toMatchObject({ kind: 'text', from: 'galpi', text: expect.stringContaining('지역') });
    expect(r.newChapters[0].title).toBe('세 번째 장 — 내가 바라는 관계');
  });

  it('완주 뒤 매일 대화는 질문 하나로 끝맺는다', () => {
    const r = replyToUser(emptyState(), { skipped: false }, ctx);
    expect(texts(r.replies)[0].endsWith('?')).toBe(true);
    expect(r.interview).toEqual(emptyState().interview);
  });
});
