import { describe, expect, it } from 'vitest';
import { ageOf, withAge } from './age';

const now = new Date('2027-01-02T12:00:00+09:00');

describe('ageOf', () => {
  it('생년월일이 있으면 만 나이로 센다', () => {
    expect(ageOf({ birthYear: 1995, birthDate: new Date('1995-06-01T00:00:00Z') }, now)).toBe(31);
    expect(ageOf({ birthYear: 1995, birthDate: new Date('1995-01-02T00:00:00Z') }, now)).toBe(32);
  });

  it('생년월일 칸이 비어 있던 사람은 태어난 해로 센다', () => {
    expect(ageOf({ birthYear: 1995, birthDate: null }, now)).toBe(32);
  });

  it('응답에서 생년과 생년월일을 빼고 나이만 남긴다', () => {
    expect(withAge({ id: 'a', birthYear: 1995, birthDate: new Date('1995-06-01T00:00:00Z') }, now)).toEqual({ id: 'a', age: 31 });
  });
});
