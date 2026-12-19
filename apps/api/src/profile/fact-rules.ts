/**
 * 사실 칸 쓰기 규칙 (가입 연결 설계 2026-12-19 5.2)
 *
 * 1. 프로필 저장(self)은 값을 보내면 self 로 쓰고 들은 값을 지운다. 빈 값은 self 칸만 지운다
 * 2. 갈피(galpi)는 빈 칸·galpi 칸만 값을 바꾸고, self·인증 칸이면 다른 값일 때 들은 값만 적는다
 * 4. 인증 칸은 프로필 저장이 바꾸지 못한다
 */
export interface FactRow {
  source: 'self' | 'galpi' | 'verified';
  value: string | null;
  verified: boolean;
  heardValue?: string | null;
  letterAllowed?: boolean | null;
}

export type SelfWrite = 'delete' | 'keep' | { value: string; source: 'self'; heardValue: null; heardAt: null };

export function selfWrite(existing: FactRow | null, value: string | null): SelfWrite {
  const next = value?.trim() ? value : null;
  if (existing?.verified || existing?.source === 'verified') return 'keep';
  if (next === null) return existing?.source === 'self' ? 'delete' : 'keep';
  return { value: next, source: 'self', heardValue: null, heardAt: null };
}

export type GalpiWrite = { value: string; source: 'galpi' } | { heardValue: string; heardAt: Date } | null;

export function galpiWrite(existing: FactRow | null, value: string, now: Date): GalpiWrite {
  if (!existing || existing.value === null || existing.source === 'galpi') return { value, source: 'galpi' };
  return existing.value === value ? null : { heardValue: value, heardAt: now };
}
