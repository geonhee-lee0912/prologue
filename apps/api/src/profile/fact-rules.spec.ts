import { describe, expect, it } from 'vitest';
import { galpiWrite, selfWrite, type FactRow } from './fact-rules';

const row = (source: FactRow['source'], value: string | null, extra: Partial<FactRow> = {}): FactRow =>
  ({ source, value, verified: source === 'verified', heardValue: null, ...extra });
const NOW = new Date('2026-12-19T00:00:00Z');

describe('사실 칸 쓰기 규칙 (가입 연결 설계 5.2)', () => {
  it('self 쓰기는 galpi 칸을 self 로 바꾸고 들은 값을 지운다', () => {
    expect(selfWrite(row('galpi', 'no', { heardValue: 'yes' }), 'sometimes'))
      .toEqual({ value: 'sometimes', source: 'self', heardValue: null, heardAt: null });
    expect(selfWrite(null, 'no')).toEqual({ value: 'no', source: 'self', heardValue: null, heardAt: null });
  });

  it('빈 값은 self 칸만 지우고 galpi·verified 칸은 둔다', () => {
    expect(selfWrite(row('self', 'no'), null)).toBe('delete');
    expect(selfWrite(row('self', 'no'), '  ')).toBe('delete');
    expect(selfWrite(row('galpi', 'A사'), null)).toBe('keep');
    expect(selfWrite(row('verified', '3'), null)).toBe('keep');
    expect(selfWrite(null, null)).toBe('keep');
  });

  it('verified 칸은 self 쓰기로 바뀌지 않는다', () => {
    expect(selfWrite(row('verified', '3'), '5')).toBe('keep');
  });

  it('galpi 쓰기 — 빈 칸·galpi 칸은 값, self 칸에 다른 값이면 heardValue 만, 같은 값이면 아무것도', () => {
    expect(galpiWrite(null, 'no', NOW)).toEqual({ value: 'no', source: 'galpi' });
    expect(galpiWrite(row('galpi', null, { letterAllowed: false }), 'A사', NOW)).toEqual({ value: 'A사', source: 'galpi' });
    expect(galpiWrite(row('galpi', 'no'), 'yes', NOW)).toEqual({ value: 'yes', source: 'galpi' });
    expect(galpiWrite(row('self', 'no'), 'yes', NOW)).toEqual({ heardValue: 'yes', heardAt: NOW });
    expect(galpiWrite(row('verified', '3'), '5', NOW)).toEqual({ heardValue: '5', heardAt: NOW });
    expect(galpiWrite(row('self', 'no'), 'no', NOW)).toBeNull();
  });
});
