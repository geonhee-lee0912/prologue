import { describe, expect, it } from 'vitest';
import { findForbidden } from '../copy/forbidden';
import { GALPI_COPY } from './copy';

const EMOJI = /\p{Extended_Pictographic}/gu;

function allLines(): string[] {
  const out: string[] = [];
  const walk = (value: unknown) => {
    if (typeof value === 'string') out.push(value);
    else if (Array.isArray(value)) value.forEach(walk);
    else if (value && typeof value === 'object') Object.values(value).forEach(walk);
  };
  walk(GALPI_COPY);
  return out;
}

describe('갈피 고정 대사', () => {
  it('금지 표현이 없다', () => {
    for (const line of allLines()) expect(findForbidden(line)).toEqual([]);
  });

  it('이모지는 한 줄에 하나까지', () => {
    for (const line of allLines()) expect((line.match(EMOJI) ?? []).length).toBeLessThanOrEqual(1);
  });

  it('안전 안내에는 이모지가 없다', () => {
    expect(GALPI_COPY.crisis.danger.match(EMOJI)).toBeNull();
    expect(GALPI_COPY.crisis.selfHarm.match(EMOJI)).toBeNull();
  });

  it('바쁜 이유는 소개 이야기나 사용자 탓을 담지 않는다 (에이전트 설계 7.3)', () => {
    expect(GALPI_COPY.busyReasons.length).toBeGreaterThan(2);
    for (const line of GALPI_COPY.busyReasons) {
      expect(line).not.toContain('소개');
      expect(line).not.toContain('말을 많이');
    }
  });

  it('횟수가 다 찼을 때는 바쁜 척하지 않고 담백하게 말한다 (에이전트 설계 9장)', () => {
    expect(GALPI_COPY.dailyLimitClose).toBe('오늘 나눌 수 있는 이야기는 여기까지예요. 내일 이어서 해요.');
    expect(GALPI_COPY.choiceOwn).toBe('직접 말할래요');
  });

  it('인터뷰라는 말을 쓰지 않는다 (스펙 5.1)', () => {
    for (const line of allLines()) expect(line).not.toContain('인터뷰');
  });

  it('편지 마감 알림은 언제 보내도 사실인 말만 — 12시간 남음은 자정을 넘길 수 있어 "오늘"이라 하지 않는다', () => {
    expect(GALPI_COPY.letter.reminder12).not.toContain('오늘');
    expect(GALPI_COPY.letter.reminder12).toContain('열두 시간 안에');
  });
});
