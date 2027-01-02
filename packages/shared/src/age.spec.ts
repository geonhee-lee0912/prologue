import { describe, expect, it } from 'vitest';
import { isBirthDate, manAge } from './age';

/** 한국 시각으로 */
const kst = (iso: string) => new Date(`${iso}+09:00`);

describe('만 나이', () => {
  it('생일 전날까지는 한 살 적고 생일 당일부터 한 살 먹는다', () => {
    expect(manAge('2008-01-03', kst('2027-01-02T23:59:59'))).toBe(18);
    expect(manAge('2008-01-03', kst('2027-01-03T00:00:00'))).toBe(19);
  });

  it('한국 날짜로 센다 — 한국은 생일인데 UTC 로는 전날이어도 생일로 본다', () => {
    expect(manAge('2008-01-03', new Date('2027-01-02T15:00:00Z'))).toBe(19);
  });

  it('DB 의 date 칸(UTC 자정)도 같은 답을 낸다', () => {
    expect(manAge(new Date('2008-01-03T00:00:00Z'), kst('2027-01-02T12:00:00'))).toBe(18);
    expect(manAge(new Date('2008-01-03T00:00:00Z'), kst('2027-01-03T12:00:00'))).toBe(19);
  });

  it('2월 29일생은 평년에 3월 1일에 한 살 먹는다', () => {
    expect(manAge('2008-02-29', kst('2027-02-28T12:00:00'))).toBe(18);
    expect(manAge('2008-02-29', kst('2027-03-01T00:00:00'))).toBe(19);
  });

  it('달력에 있는 날짜만 생년월일로 받는다', () => {
    expect(isBirthDate('2008-02-29')).toBe(true);
    expect(isBirthDate('2007-02-29')).toBe(false);
    expect(isBirthDate('2008-13-01')).toBe(false);
    expect(isBirthDate('20080101')).toBe(false);
  });
});
