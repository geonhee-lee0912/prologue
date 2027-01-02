/**
 * 만 나이 (운영자 2027-01-02) — 가입 자격과 화면에 보이는 나이 모두 한국 날짜로 생일이 지났는지까지 센다.
 * 생년월일은 나이 계산에만 쓰고, 다른 사용자에게는 나이 숫자만 보인다.
 */
const KST_OFFSET_MS = 9 * 60 * 60 * 1000;

/** 'YYYY-MM-DD' 인가 — 달력에 있는 날짜만 */
export function isBirthDate(value: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (!m) return false;
  const [y, mo, d] = m.slice(1).map(Number);
  const date = new Date(Date.UTC(y, mo - 1, d));
  return date.getUTCFullYear() === y && date.getUTCMonth() === mo - 1 && date.getUTCDate() === d;
}

/**
 * 만 나이. birthDate 는 'YYYY-MM-DD' 또는 그 날의 UTC 자정 Date(Postgres date 칸을 읽은 값).
 * 2월 29일생은 평년에 3월 1일에 한 살 먹는다.
 */
export function manAge(birthDate: string | Date, now: Date): number {
  const [y, m, d] = typeof birthDate === 'string'
    ? birthDate.split('-').map(Number)
    : [birthDate.getUTCFullYear(), birthDate.getUTCMonth() + 1, birthDate.getUTCDate()];
  const today = new Date(now.getTime() + KST_OFFSET_MS);
  const [ty, tm, td] = [today.getUTCFullYear(), today.getUTCMonth() + 1, today.getUTCDate()];
  const birthdayPassed = tm > m || (tm === m && td >= d);
  return ty - y - (birthdayPassed ? 0 : 1);
}
