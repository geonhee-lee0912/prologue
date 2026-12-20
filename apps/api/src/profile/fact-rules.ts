import { encodeChoice, isProfileItemKey, PROFILE_ITEMS, type ProfileItem } from '@prologue/shared';
import type { PrismaService } from '../prisma/prisma.service';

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

type FactTx = Pick<PrismaService, 'profileFact'>;

/** 선택지 항목은 코드로 — 이미 코드면 그대로, 화면·버튼 글이면 코드로, 못 바꾸면 null */
function galpiCode(key: string, value: string): string | null {
  if (!isProfileItemKey(key)) return value;
  const options = (PROFILE_ITEMS[key] as ProfileItem).options;
  if (!options) return value;
  return options.some((o) => o.code === value) ? value : encodeChoice(key, value);
}

/**
 * 갈피(수집·버튼 답)가 들은 값을 사실 칸에 적는다 — 규칙 2.
 * 선택지 항목인데 코드로 못 바꾸는 글은 값으로 쓰지 않고 들은 값으로만 남긴다(같은 값을 다른 표기로 적어 다르다고 보지 않게).
 */
export async function writeGalpiFact(tx: FactTx, userId: string, key: string, value: string, now: Date): Promise<void> {
  const [existing] = (await tx.profileFact.findMany({ where: { userId, key } })) as unknown as FactRow[];
  const code = galpiCode(key, value);
  const where = { userId_key: { userId, key } };
  if (code === null) {
    const heard = { heardValue: value, heardAt: now };
    await tx.profileFact.upsert({ where, create: { userId, key, ...heard }, update: heard });
    return;
  }
  const write = galpiWrite(existing ?? null, code, now);
  if (!write) return;
  await tx.profileFact.upsert({ where, create: { userId, key, ...write }, update: write });
}
