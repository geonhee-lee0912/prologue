import { describe, expect, it } from 'vitest';
import { findForbidden } from '../copy';
import { POLICY } from '../policy';
import { PERSON_CHAT_COPY, POLITE_END_NOTE, politeEndNoteFrom } from './rooms';

describe('사람 대화 계약과 문구', () => {
  it('문구는 금지 표현도 압박 낱말도 없다 (하드룰 6)', () => {
    for (const [key, text] of Object.entries(PERSON_CHAT_COPY)) {
      expect(findForbidden(text), key).toEqual([]);
      expect(text, key).not.toMatch(/기다리고 있|빨리|놓치|읽었/);
    }
  });

  it('메시지 푸시에는 이름도 본문 자리도 없다 (잠금 화면에 티 나지 않게)', () => {
    expect(PERSON_CHAT_COPY.pushTitle).toBe('프롤로그');
    expect(PERSON_CHAT_COPY.pushBody).toBe('새 메시지가 왔어요');
    expect(PERSON_CHAT_COPY.pushBody).not.toContain('{');
  });

  it('정중히 끝냄 문장은 앱에 있던 그대로다', () => {
    expect(politeEndNoteFrom('하린')).toBe(`하린 님이 ${POLITE_END_NOTE}`);
    expect(POLITE_END_NOTE).toBe('이번 대화는 여기서 마무리하고 싶다는 말을 갈피에게 전해 왔어요. 누구의 잘못도 아니에요. 다음 소개는 갈피가 이어서 찾을게요.');
  });

  it('메시지는 1,000자까지', () => {
    expect(POLICY.conversation.messageMaxChars).toBe(1000);
  });
});
