import { ErrorCode } from '@prologue/shared';
import { describe, expect, it, vi } from 'vitest';
import { ApiError, type OnboardingStep } from '../lib/api';
import { readSessionEntry, routeForStep, stepLabels } from '../lib/onboarding-route';
import { saveResumeIntro } from './resume-profile-intro';

const stored = async () => 'sample-session';
const completed = async () => ({ nextStep: 'completed' as const });
describe('앱 재진입과 로그인 직후 가입 상태 확인', () => {
  it('토큰이 없으면 게스트이고 저장소를 읽지 못한 경우에는 다시 시도한다', async () => {
    const fetch = vi.fn(completed);
    expect(await readSessionEntry(async () => null, fetch)).toEqual({ kind: 'guest' });
    expect(await readSessionEntry(async () => { throw new Error(); }, fetch)).toEqual({ kind: 'error' });
    expect(fetch).not.toHaveBeenCalled();
  });
  it('서버가 완료를 응답해야 홈으로 들어가며 복귀 목적지는 인증 화면만 허용한다', async () => {
    expect(await readSessionEntry(stored, completed)).toEqual({ kind: 'ready', destination: '/friends' });
    expect(await readSessionEntry(stored, completed, 'verification')).toEqual({ kind: 'ready', destination: '/my/j03-verifications' });
    expect(await readSessionEntry(stored, completed, '/other')).toEqual({ kind: 'ready', destination: '/friends' });
  });
  it('본인인증·기본 프로필은 남은 단계로 바로 잇고, 알 수 없는 단계를 홈으로 통과시키지 않는다', async () => {
    for (const step of Object.keys(stepLabels) as Array<keyof typeof stepLabels>) {
      expect(await readSessionEntry(stored, async () => ({ nextStep: step }), 'verification')).toEqual({ kind: 'pending', step });
      expect(routeForStep(step)).not.toBe('/friends');
    }
    expect(routeForStep('identity_verification')).toBe('/a03-login?mode=signup&step=consent');
    expect(routeForStep('basic_profile')).toBe('/me/write-profile');
    expect(await readSessionEntry(stored, async () => ({ nextStep: 'face_verification' as OnboardingStep }))).toEqual({ kind: 'error' });
    expect(await readSessionEntry(stored, async () => ({ nextStep: 'unknown' as OnboardingStep }))).toEqual({ kind: 'error' });
    expect(await readSessionEntry(stored, async () => null as never)).toEqual({ kind: 'error' });
  });
  it('만료·접근 제한과 일시적 실패를 구분하며 재확인은 서버만 다시 조회한다', async () => {
    for (const [status, kind] of [[401, 'expired'], [403, 'expired'], [503, 'error']] as const) {
      expect(await readSessionEntry(stored, async () => { throw new ApiError('mock', '', status); })).toEqual({ kind });
    }
    const fetch = vi.fn(completed).mockRejectedValueOnce(new Error('offline'));
    expect(await readSessionEntry(stored, fetch)).toEqual({ kind: 'error' });
    expect(await readSessionEntry(stored, fetch)).toEqual({ kind: 'ready', destination: '/friends' });
    expect(fetch).toHaveBeenCalledTimes(2);
  });
  it('정지된 계정은 다른 접근 제한과 구분한다 — 정지 사실과 문의할 곳을 알리려고', async () => {
    const refused = (code: string) => readSessionEntry(stored, async () => { throw new ApiError(code, '', 403); });
    expect(await refused(ErrorCode.ACCOUNT_SUSPENDED)).toEqual({ kind: 'suspended' });
    expect(await refused(ErrorCode.ACCOUNT_WITHDRAWN)).toEqual({ kind: 'withdrawn' });
  });
  it('쉬었다 켜서 401 이면 로그인을 새로 이어 한 번 더 묻는다 — 15분마다 다시 로그인하지 않게', async () => {
    const asked: string[] = [];
    const fetch = async (token: string) => { asked.push(token); if (token === 'sample-session') throw new ApiError('UNAUTHORIZED', '', 401); return { nextStep: 'completed' as const }; };
    expect(await readSessionEntry(stored, fetch, undefined, async () => 'fresh')).toEqual({ kind: 'ready', destination: '/friends' });
    expect(asked).toEqual(['sample-session', 'fresh']);
  });
  it('이어 주지 못한 까닭대로 가른다 — 끝난 로그인·정지·연결 문제', async () => {
    const stale = async () => { throw new ApiError('UNAUTHORIZED', '', 401); };
    const after = (refresh: () => Promise<string | null>) => readSessionEntry(stored, stale, undefined, refresh);
    expect(await after(async () => null)).toEqual({ kind: 'expired' });
    expect(await after(stale)).toEqual({ kind: 'expired' });
    expect(await after(async () => { throw new ApiError(ErrorCode.ACCOUNT_SUSPENDED, '', 403); })).toEqual({ kind: 'suspended' });
    expect(await after(async () => { throw new TypeError('offline'); })).toEqual({ kind: 'error' });
    expect(await after(async () => 'still-stale')).toEqual({ kind: 'expired' });
  });
  it('로그인 계정이 그대로일 때만 확인한 소개문 한 필드를 저장하고 재확인할 수 있다', async () => {
    const controller = new AbortController();
    const text = '바쁜 하루 끝에 자전거로 동네를 산책하고 맛있는 빵집을 찾아 다니는 걸 좋아해요.';
    const patch = vi.fn().mockResolvedValue(undefined);
    expect(await saveResumeIntro(text, 'different-session', stored, patch, controller.signal)).toBe('expired');
    expect(await saveResumeIntro('  ', 'sample-session', stored, patch, controller.signal)).toBe('invalid');
    expect(patch).not.toHaveBeenCalled();
    expect(await saveResumeIntro(text + ' ', 'sample-session', stored, patch, controller.signal)).toBe('saved');
    expect(patch).toHaveBeenCalledWith('sample-session', { intro: text });
    controller.abort();
    expect(await saveResumeIntro(text, 'sample-session', stored, patch, controller.signal)).toBe('error');
    expect(patch).toHaveBeenCalledTimes(1);
  });
});
