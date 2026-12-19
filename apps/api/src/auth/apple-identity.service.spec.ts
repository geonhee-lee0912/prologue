import { describe, expect, it } from 'vitest';
import { AppleIdentityService } from './apple-identity.service';

const service = (mode?: string) => new AppleIdentityService({ get: () => mode } as never);

describe('Apple 신원 (모의)', () => {
  it('같은 토큰은 같은 ID, 다른 토큰은 다른 ID', async () => {
    const a = await service('mock').getUserInfo('mock_apple_tester1');
    expect(await service().getUserInfo('mock_apple_tester1')).toEqual(a);
    expect(await service('mock').getUserInfo('mock_apple_tester2')).not.toEqual(a);
    expect(a.appleId).toHaveLength(16);
  });

  it('real 모드는 아직 막는다', async () => {
    await expect(service('real').getUserInfo('token')).rejects.toMatchObject({ code: 'INTERNAL_ERROR', status: 501 });
  });
});
