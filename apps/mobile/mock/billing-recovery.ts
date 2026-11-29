import { emptyShop, finishCheckout } from '../domain/shop';

const phases = ['pending', 'approved', 'declined', 'voided', 'paid', 'failed', 'cancelled'] as const;
type Phase = typeof phases[number];
export interface DemoOrder { version: 1; sequence: number; date: string; phase: Phase }
export type RecoveryAction = 'start' | 'approve' | 'decline' | 'void' | 'check' | 'reset';

export function parseDemoOrder(raw: string | null): DemoOrder | null {
  if (raw === null) return null;
  const value = JSON.parse(raw) as Partial<DemoOrder> | null;
  if (!value || value.version !== 1 || !Number.isSafeInteger(value.sequence) || value.sequence! < 1
    || typeof value.date !== 'string' || !Number.isFinite(Date.parse(value.date)) || !phases.includes(value.phase!)) {
    throw new Error('모의 구매 기록을 확인할 수 없어요.');
  }
  return { version: 1, sequence: value.sequence!, date: value.date, phase: value.phase! };
}

export function updateDemoOrder(record: DemoOrder | null, action: RecoveryAction, now: Date, expected: number | null) {
  if (action !== 'check' && expected !== (record?.sequence ?? null)) return record;
  if (action === 'start' || action === 'reset') {
    const allowed = action === 'reset' ? record?.phase === 'paid' : (!record || record.phase === 'failed' || record.phase === 'cancelled');
    if (!allowed) return record;
    return { version: 1, sequence: (record?.sequence ?? 0) + 1, date: now.toISOString(), phase: 'pending' } satisfies DemoOrder;
  }
  if (!record) return record;
  if (action === 'check') {
    const terminal = { approved: 'paid', declined: 'failed', voided: 'cancelled' } as const;
    if (record.phase === 'approved' || record.phase === 'declined' || record.phase === 'voided') {
      return { ...record, phase: terminal[record.phase] };
    }
    return record;
  }
  if (record.phase !== 'pending') return record;
  return { ...record, phase: ({ approve: 'approved', decline: 'declined', void: 'voided' } as const)[action] };
}

/** 기기에 저장한 모의 영수증에서 이 주문 한 건의 같은 지급분을 재구성한다. */
export function demoGrants(order: DemoOrder) {
  if (order.phase !== 'paid') return [];
  const shop = { ...emptyShop(), order: { id: order.sequence, product: 'membership', status: 'pending', submittedAt: order.date } } as const;
  return finishCheckout(shop, order.sequence, 'paid', new Date(order.date))!.granted;
}

export const demoKey = 'prologue.dev.framed.synthetic-checkout.v1';

/** 두 창이 함께 열린 경우에도 가장 최근 주문에만 스토어 응답을 적용한다. */
export async function applyRecoveryAction(action: RecoveryAction, expected: number | null) {
  if (!__DEV__ || typeof window === 'undefined' || window.name !== 'prologue-device-frame'
    || !['localhost', '127.0.0.1'].includes(window.location.hostname)
    || new URLSearchParams(window.location.search).get('preview') !== 'isolated-billing-recovery') {
    throw new Error('로컬 앱 프레임에서 열어주세요.');
  }
  if (!window.navigator.locks) throw new Error('이 브라우저에서는 모의 구매 기록을 안전하게 열 수 없어요.');
  return window.navigator.locks.request(demoKey, () => {
    const previous = parseDemoOrder(window.localStorage.getItem(demoKey));
    const next = updateDemoOrder(previous, action, new Date(), expected);
    if (next !== previous) window.localStorage.setItem(demoKey, JSON.stringify(next));
    return next;
  });
}
