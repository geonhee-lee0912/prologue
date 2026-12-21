import { describe, expect, it } from 'vitest';
import { findForbidden } from '../copy';
import { GALPI_COPY } from '../galpi';
import { LETTER_STORY_MAX } from './contract';

describe('편지 계약과 갈피 편지 문구', () => {
  it('편지 문구는 금지 표현도 압박 낱말도 없다 (하드룰 6, 컨셉 v2 3.3)', () => {
    for (const [key, text] of Object.entries(GALPI_COPY.letter)) {
      expect(findForbidden(text), key).toEqual([]);
      expect(text, key).not.toMatch(/기다리고 있|빨리|놓치/);
    }
  });

  it('내 이야기 한 문단의 길이는 앱과 같다', () => {
    expect(LETTER_STORY_MAX).toBe(300);
  });
});
