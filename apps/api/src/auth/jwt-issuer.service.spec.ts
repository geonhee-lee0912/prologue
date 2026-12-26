import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { JwtIssuerService } from './jwt-issuer.service';

const NOW = new Date('2026-12-26T00:00:00Z');
const NINETY_DAYS_LATER = new Date('2027-03-26T00:00:00Z');

function setup() {
  const refreshToken = {
    create: vi.fn().mockResolvedValue({ id: 'new' }),
    update: vi.fn().mockResolvedValue({}),
  };
  const prisma = { refreshToken, $transaction: (run: (tx: unknown) => unknown) => run({ refreshToken }) };
  return { refreshToken, service: new JwtIssuerService({} as never, {} as never, prisma as never) };
}

describe('로그인이 이어지는 기간', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.setSystemTime(NOW);
  });
  afterEach(() => {
    vi.useRealTimers();
  });

  it('로그인하면 90일 동안 이어진다', async () => {
    const { refreshToken, service } = setup();
    await service.issueRefreshToken('user');
    expect(refreshToken.create.mock.calls[0][0].data.expiresAt).toEqual(NINETY_DAYS_LATER);
  });

  it('앱을 쓰면 그날부터 다시 90일이다', async () => {
    const { refreshToken, service } = setup();
    await service.rotateRefreshToken('old', 'user');
    expect(refreshToken.create.mock.calls[0][0].data.expiresAt).toEqual(NINETY_DAYS_LATER);
    expect(refreshToken.update.mock.calls[0][0]).toMatchObject({ where: { id: 'old' }, data: { revokedAt: NOW } });
  });
});
