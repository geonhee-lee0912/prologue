import { describe, expect, it } from 'vitest';
import { BUTTON_SIZES, buttonColors, choiceKind, ctaBottomPadding } from './ds';
import { COLORS } from './tokens';

describe('디자인 시스템 — 토스 TDS 규칙 (docs/agent/design-system.md)', () => {
  it('버튼 크기마다 높이와 둥글기를 묶는다: 56·16 · 48·14 · 38·10 · 32·8', () => {
    expect(Object.entries(BUTTON_SIZES).map(([h, s]) => [Number(h), s.radius])).toEqual([[32, 8], [38, 10], [48, 14], [56, 16]]);
  });

  it('맨 아래 버튼의 아래 여백은 안전 영역과 18 중 큰 값, 안전 영역은 34까지만 센다', () => {
    expect(ctaBottomPadding(0)).toBe(18);
    expect(ctaBottomPadding(21)).toBe(21);
    expect(ctaBottomPadding(48)).toBe(34);
  });

  it('두세 가지 중 하나는 알약 막대, 다섯 개 이상이거나 여러 개 고르면 칩', () => {
    expect(choiceKind(2, false)).toBe('pill');
    expect(choiceKind(4, false)).toBe('pill');
    expect(choiceKind(5, false)).toBe('chips');
    expect(choiceKind(3, true)).toBe('chips');
  });

  it('알약 막대 한 칸에 글자가 다 들어가지 않으면 칩으로 둔다 (360 폭 기준)', () => {
    expect(choiceKind(['비흡연', '가끔 흡연', '흡연'], false)).toBe('pill');
    expect(choiceKind(['여성', '남성'], false)).toBe('pill');
    expect(choiceKind(['괜찮아요', '상황에 따라 달라요', '어려워요'], false)).toBe('chips');
    expect(choiceKind(['술은 마시지 않아요', '특별한 날만', '가끔 마셔요', '자주 마셔요'], false)).toBe('chips');
  });

  it('비활성 주 버튼은 흐린 코랄이 아니라 회색이다 (운영자 2026-12-06)', () => {
    expect(buttonColors('primary', true, COLORS)).toEqual({ background: COLORS.line, text: COLORS.sub });
    expect(buttonColors('primary', false, COLORS)).toEqual({ background: COLORS.mark, text: COLORS.onMark });
  });

  it('보조 버튼은 선 없는 옅은 회색 바탕, 위험 약한 버튼은 옅은 빨강 바탕에 빨간 글자', () => {
    expect(buttonColors('secondary', false, COLORS)).toEqual({ background: COLORS.fill, text: COLORS.ink });
    expect(buttonColors('dangerWeak', false, COLORS)).toEqual({ background: COLORS.dangerWeak, text: COLORS.danger });
  });
});
