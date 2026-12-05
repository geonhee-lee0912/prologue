import { describe, expect, it } from 'vitest';
import { demoGrants, parseDemoOrder, updateDemoOrder } from './billing-recovery';

const now = new Date(2026, 10, 29, 12);
const pending = () => updateDemoOrder(null, 'start', now, null)!;
describe('격리된 모의 주문 복구', () => {
  it('앱을 다시 열어도 응답 전에는 구매를 중복 시작하지 않는다', () => {
    const prior = pending();
    const restored = parseDemoOrder(JSON.stringify(prior))!;
    expect(updateDemoOrder(restored, 'start', now, restored.sequence)).toBe(restored);
    expect(updateDemoOrder(restored, 'check', now, null)).toBe(restored);
    expect(demoGrants(restored)).toEqual([]);
  });
  it('늦은 승인 응답과 두 번의 복구에서 같은 원래 연결권 한 장만 재구성한다', () => {
    const prior = pending();
    const approved = updateDemoOrder(prior, 'approve', now, prior.sequence)!;
    const loaded = updateDemoOrder(parseDemoOrder(JSON.stringify(approved)), 'check', now, null)!;
    expect(loaded.phase).toBe('paid');
    expect(updateDemoOrder(loaded, 'check', now, null)).toBe(loaded);
    expect(demoGrants(loaded)).toHaveLength(1);
    expect(demoGrants(parseDemoOrder(JSON.stringify(loaded))!)).toEqual(demoGrants(loaded));
  });
  it.each(['decline', 'void'] as const)('실패·취소 확정 후에만 재시도하고 이전 창 응답은 무시한다 (%s)', action => {
    const prior = pending();
    const response = updateDemoOrder(prior, action, now, prior.sequence)!;
    expect(updateDemoOrder(response, 'start', now, response.sequence)).toBe(response);
    const terminal = updateDemoOrder(response, 'check', now, null)!;
    expect(demoGrants(terminal)).toEqual([]);
    const next = updateDemoOrder(terminal, 'start', now, terminal.sequence)!;
    expect(next.sequence).toBe(prior.sequence + 1);
    expect(updateDemoOrder(next, 'approve', now, prior.sequence)).toBe(next);
  });
  it('손상된 기록을 구매 가능한 상태로 간주하지 않는다', () => {
    expect(() => parseDemoOrder('{"phase":"paid"}')).toThrow();
  });
});
