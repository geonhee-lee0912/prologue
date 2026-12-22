import { describe, expect, it } from 'vitest';
import { findForbidden } from '../copy/forbidden';
import { CONDUCT_COPY, GALPI_COPY } from './copy';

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

  it('무시·노쇼·기다림 문구는 승인된 글자 그대로다 (무시·노쇼·기다림 설계 11장)', () => {
    expect(GALPI_COPY.letter.partnerSilent).toBe('이번 편지는 상대가 답하지 못한 채 닫혔어요. 무언가 잘못해서가 아니에요. 다음 편지를 이어서 찾을게요.');
    expect(GALPI_COPY.conduct.slowed).toBe('요즘 답 없이 지나간 연결이 거듭 있어서, 당분간 편지를 조금 천천히 가져올게요. 어려울 땐 넘기거나 정중히 끝내도 괜찮아요.');
    expect(GALPI_COPY.conduct.noShowNotice).toBe('전할 안내가 있어요. 아래에서 확인해 주세요.');
    expect(GALPI_COPY.conduct.appealResult).toBe('보내 주신 사정을 읽었어요. 결과를 아래에서 확인해 주세요.');
    expect(CONDUCT_COPY.beforeAccept).toBe('답 없이 지나가는 일이 거듭되면 새 편지가 줄어요. 마음이 바뀌면 언제든 넘기거나 정중히 끝낼 수 있어요.');
    expect(CONDUCT_COPY.slowedRow).toBe('새 편지가 조금 줄었어요');
    expect(CONDUCT_COPY.appealHint).toBe('건강처럼 말하기 어려운 사정은 자세히 적지 않아도 돼요.');
    for (const line of Object.values(CONDUCT_COPY)) expect(findForbidden(line)).toEqual([]);
  });

  it('인터뷰라는 말을 쓰지 않는다 (스펙 5.1)', () => {
    for (const line of allLines()) expect(line).not.toContain('인터뷰');
  });

  it('편지 마감 알림은 언제 보내도 사실인 말만 — 12시간 남음은 자정을 넘길 수 있어 "오늘"이라 하지 않는다', () => {
    expect(GALPI_COPY.letter.reminder12).not.toContain('오늘');
    expect(GALPI_COPY.letter.reminder12).toContain('열두 시간 안에');
  });
});
