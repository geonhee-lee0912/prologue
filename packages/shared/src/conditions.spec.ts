import { describe, expect, it } from 'vitest';
import { CONDITION_KINDS, canFilter, filterLevels, isConditionLevel, meetsFilter, verifiedConditionLine } from './conditions';

describe('조건 정보 세 겹', () => {
  it('첫 판은 재직·소득이다 — 학력은 인증하지 않고 본인 진술로만 받는다', () => {
    expect(CONDITION_KINDS).toEqual(['employment', 'income']);
  });

  it('필터는 가장 낮은 단계를 빼고 고른다', () => {
    expect(filterLevels('income').map(l => l.level)).toEqual([1, 2, 3, 4]);
    expect(filterLevels('employment')).toEqual([{ level: 0, label: '재직 중' }]);
  });

  it('필터는 내가 인증해야 걸 수 있지만 내 값이 높을 필요는 없다', () => {
    expect(canFilter(undefined)).toBe(false);
    expect(canFilter({ level: 0, at: '2026-12-01T00:00:00Z' })).toBe(true);
  });

  it('상대가 인증하지 않았거나 기준 아래면 맞지 않는다', () => {
    expect(meetsFilter(undefined, 1)).toBe(false);
    expect(meetsFilter({ level: 1, at: '' }, 2)).toBe(false);
    expect(meetsFilter({ level: 2, at: '' }, 2)).toBe(true);
  });

  it('단계 범위를 벗어난 값은 받지 않는다', () => {
    expect(isConditionLevel('income', 4)).toBe(true);
    expect(isConditionLevel('income', 5)).toBe(false);
    expect(isConditionLevel('income', 1.5)).toBe(false);
  });

  it('편지에는 단계와 인증한 연·월만 담긴다', () => {
    expect(verifiedConditionLine('income', { level: 2, at: '2026-03-15T03:00:00+09:00' })).toBe('연 소득 · 5천만 원 이상 (2026년 3월 인증)');
  });
});
