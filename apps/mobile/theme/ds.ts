/**
 * 디자인 시스템의 규칙 — 토스 TDS 의 크기·여백 규칙에 프롤로그 색·글자를 입힌 것 (docs/agent/design-system.md).
 * 화면을 그리는 부품은 components/ds/ 에 있고, 여기에는 시험할 수 있는 값과 계산만 둔다.
 */
import type { TextStyle } from 'react-native';
import { COLORS, RADIUS, TYPE } from './tokens';

export type ButtonSize = 32 | 38 | 48 | 56;
export type ButtonKind = 'primary' | 'weak' | 'secondary' | 'danger' | 'dangerWeak';

/** 높이 · 둥글기 · 좌우 여백 · 글자 (TDS tiny·medium·large·big) */
export const BUTTON_SIZES: Record<ButtonSize, { radius: number; paddingX: number; text: TextStyle }> = {
  32: { radius: RADIUS.xs, paddingX: 10, text: { fontSize: 13, lineHeight: 18, fontWeight: '600' } },
  38: { radius: RADIUS.s, paddingX: 16, text: TYPE.action },
  48: { radius: RADIUS.m, paddingX: 16, text: { ...TYPE.label } },
  56: { radius: RADIUS.l, paddingX: 28, text: TYPE.primaryButton },
};

type Colors = Pick<typeof COLORS, 'mark' | 'onMark' | 'markWeak' | 'onMarkWeak' | 'fill' | 'ink' | 'danger' | 'dangerWeak' | 'onInk' | 'line' | 'sub'>;

/** 버튼 바탕과 글자. 비활성 주 버튼은 회색 (운영자 2026-12-06), 그 밖의 비활성은 부품이 흐리게 그린다 */
export function buttonColors(kind: ButtonKind, disabled: boolean, c: Colors): { background: string; text: string } {
  if (disabled && kind === 'primary') return { background: c.line, text: c.sub };
  return {
    primary: { background: c.mark, text: c.onMark },
    weak: { background: c.markWeak, text: c.onMarkWeak },
    secondary: { background: c.fill, text: c.ink },
    danger: { background: c.danger, text: c.onInk },
    dangerWeak: { background: c.dangerWeak, text: c.danger },
  }[kind];
}

/** 맨 아래 고정 버튼의 아래 여백: 안전 영역과 18 중 큰 값. 안전 영역은 34까지만 센다 (TDS BottomCTA) */
export function ctaBottomPadding(safeBottom: number): number {
  return Math.max(Math.min(safeBottom, 34), 18);
}

/** 2~4개 중 하나는 알약 막대, 그 밖은 칩 */
export function choiceKind(options: number | readonly string[], multiple: boolean): 'pill' | 'chips' {
  const count = typeof options === 'number' ? options : options.length;
  if (multiple || count < 2 || count > 4) return 'chips';
  if (typeof options === 'number') return 'pill';
  // 360 폭 화면에서 막대 안쪽(좌우 여백 20·막대 안 4 빼고)을 나눈 한 칸에 16 글자가 다 들어가는지
  const cell = (360 - 2 * 20 - 8) / count - 8;
  return Math.max(...options.map(o => o.length)) <= Math.floor(cell / 16) ? 'pill' : 'chips';
}
