/**
 * 내 조건 정보 세 겹의 모의 상태 (컨셉 v2 6장). 실제 확인은 서버와 인증 업체가 하고, 여기서는 흐름만 보인다.
 * 인증은 멤버십에 포함되고, 멤버십이 아니면 결제한 실비 1건을 쓴다 (5.6). 확인을 시작한 뒤에는 철회할 수 없다 (5.7)
 */
import { CONDITION_KINDS, canFilter, filterLevels, isConditionLevel, verifiedConditionLine, type ConditionKind, type ConditionVerification } from '@prologue/shared';
import { paidUntil, type ShopLedger } from './shop';

export interface ConditionRecord {
  /** 확인 중 — 어떻게 냈는지 남긴다 */
  checking?: { since: string; paid: 'membership' | 'fee' };
  verified?: ConditionVerification;
  /** 이 단계 이상인 분만 소개 */
  filter?: number;
  /** 소개 편지에 담기 */
  visible?: boolean;
}
export type MyConditions = Partial<Record<ConditionKind, ConditionRecord>>;

/** 조건 인증이 포함된 멤버십인가 — 무료 체험(운영자 결정 12-06)과 유예 중은 포함하지 않는다 */
export const membershipCovers = (shop: ShopLedger, now: Date) =>
  !!shop.membership && !shop.membership.grace && +paidUntil(shop.membership) > +now;

export type CheckStart = 'membership' | 'fee' | 'needsFee' | 'busy';
export function checkStart(conditions: MyConditions, shop: ShopLedger, kind: ConditionKind, now: Date): CheckStart {
  if (conditions[kind]?.checking) return 'busy';
  if (membershipCovers(shop, now)) return 'membership';
  return (shop.conditionChecks ?? 0) > 0 ? 'fee' : 'needsFee';
}

export function startCheck(conditions: MyConditions, shop: ShopLedger, kind: ConditionKind, now: Date) {
  const how = checkStart(conditions, shop, kind, now);
  if (how !== 'membership' && how !== 'fee') return null;
  return {
    conditions: { ...conditions, [kind]: { ...conditions[kind], checking: { since: now.toISOString(), paid: how } } },
    shop: how === 'fee' ? { ...shop, conditionChecks: (shop.conditionChecks ?? 1) - 1 } : shop,
  };
}

/** 확인이 끝나면 결과 단계와 연·월이 남는다. 다시 인증해 단계가 바뀌면 걸어 둔 필터·공개는 그대로 둔다 */
export function finishCheck(conditions: MyConditions, kind: ConditionKind, level: number, now: Date): MyConditions | null {
  const record = conditions[kind];
  if (!record?.checking || !isConditionLevel(kind, level)) return null;
  const { checking: _, ...rest } = record;
  return { ...conditions, [kind]: { ...rest, verified: { level, at: now.toISOString() } } };
}

export function setFilter(conditions: MyConditions, kind: ConditionKind, filter: number | null): MyConditions | null {
  const record = conditions[kind];
  if (!canFilter(record?.verified)) return null;
  if (filter !== null && !filterLevels(kind).some(l => l.level === filter)) return null;
  const { filter: _, ...rest } = record!;
  return { ...conditions, [kind]: filter === null ? rest : { ...rest, filter } };
}

export function setVisible(conditions: MyConditions, kind: ConditionKind, visible: boolean): MyConditions | null {
  const record = conditions[kind];
  if (!record?.verified) return null;
  return { ...conditions, [kind]: { ...record, visible } };
}

/** 인증하고 공개를 고른 조건만 편지에 담는 줄로 */
export const myVerifiedLines = (conditions: MyConditions) => CONDITION_KINDS.flatMap(kind => {
  const record = conditions[kind];
  return record?.verified && record.visible ? [verifiedConditionLine(kind, record.verified)] : [];
});
