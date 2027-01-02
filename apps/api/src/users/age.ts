import { manAge } from '@prologue/shared';

/** 나이를 세는 데 필요한 칸 — select 에 함께 넣는다 */
export const AGE_FIELDS = { birthYear: true, birthDate: true } as const;

type Born = { birthYear: number; birthDate: Date | null };

/**
 * 만 나이 (운영자 2027-01-02). 생년월일 칸이 생기기 전 가입한 사람은 태어난 해로 센다(올해 - 태어난 해, 한국 기준).
 * 생년월일은 응답에 넣지 않고 이 숫자만 넣는다.
 */
export function ageOf(user: Born, now: Date = new Date()): number {
  if (user.birthDate) return manAge(user.birthDate, now);
  return new Date(now.getTime() + 9 * 60 * 60 * 1000).getUTCFullYear() - user.birthYear;
}

/** 생년 칸을 빼고 나이 숫자로 바꾼다 */
export function withAge<T extends Born>(user: T, now: Date = new Date()): Omit<T, 'birthYear' | 'birthDate'> & { age: number } {
  const { birthYear: _y, birthDate: _d, ...rest } = user;
  return { ...rest, age: ageOf(user, now) };
}
