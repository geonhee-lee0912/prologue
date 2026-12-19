import { ErrorCode, emptyProfile, type SignupProfile } from '@prologue/shared';
import { describe, expect, it } from 'vitest';
import { ApiError, type BasicProfileView, type SaveBasicProfileBody } from '../lib/api';
import { loadProfileFromServer, religionSave, saveCriteriaToServer, saveProfileToServer, type ProfileServerDeps } from '../lib/profile-server';

const profile: SignupProfile = { ...emptyProfile, introductionName: '지은', photos: ['file:a', 'file:b', 'file:c'] };

function deps(over: Partial<ProfileServerDeps['api']> = {}, token: string | null = 'tok') {
  const calls = { uploads: [] as string[], saved: [] as SaveBasicProfileBody[], criteria: [] as unknown[] };
  const d: ProfileServerDeps = {
    getAccessToken: async () => token,
    refresh: async () => null,
    toUpload: async uri => ({ uri }),
    api: {
      uploadPhoto: async (_t, asset) => { calls.uploads.push(asset.uri); return { id: 'new-' + asset.uri } as never; },
      saveBasicProfile: async (_t, body) => {
        calls.saved.push(body);
        return { ...body.profile, photos: body.photoIds.map(id => 'https://x/' + id), photoIds: body.photoIds, identity: { gender: 'female', birthYear: 1995 }, nextStep: 'completed' };
      },
      getBasicProfile: async () => ({ ...emptyProfile, introductionName: '지은', photos: ['https://x/1', 'https://x/2'], photoIds: ['p1', 'p2'], identity: { gender: 'female', birthYear: 1995 } }) as BasicProfileView,
      saveIntroductionCriteria: async (_t, body) => { calls.criteria.push(body); return { saved: true }; },
      ...over,
    },
  };
  return { d, calls };
}
const job = { profile, religionConsent: false, politicalViewConsent: false, photoIds: { 'file:b': 'pb' } };

describe('기본 프로필을 서버에 저장 (가입 연결 설계 6.4)', () => {
  it('이미 올린 사진은 다시 올리지 않는다', async () => {
    const { d, calls } = deps();
    await saveProfileToServer(d, job);
    expect(calls.uploads).toEqual(['file:a', 'file:c']);
  });

  it('사진 순서대로 ID 를 보낸다', async () => {
    const { d, calls } = deps();
    const res = await saveProfileToServer(d, job);
    expect(calls.saved[0].photoIds).toEqual(['new-file:a', 'pb', 'new-file:c']);
    expect(calls.saved[0].profile).not.toHaveProperty('photos');
    expect(res).toMatchObject({ kind: 'ok', nextStep: 'completed', photoIds: { 'file:a': 'new-file:a', 'file:b': 'pb', 'file:c': 'new-file:c' } });
    if (res.kind === 'ok') expect(res.profile.photos).toEqual(profile.photos);
  });

  it('사진 하나가 실패하면 그 URI 를 알려 주고 프로필은 보내지 않는다', async () => {
    const { d, calls } = deps({ uploadPhoto: async (_t, asset) => { if (asset.uri === 'file:c') throw new ApiError(ErrorCode.VALIDATION_ERROR, '', 400); return { id: 'x' } as never; } });
    expect(await saveProfileToServer(d, job)).toEqual({ kind: 'photoFailed', uri: 'file:c' });
    expect(calls.saved).toEqual([]);
  });

  it('사진을 올리다 연결이 끊기면 network — 기기에서 사진을 못 읽으면 photoFailed', async () => {
    const down = deps({ uploadPhoto: async () => { throw new TypeError('Failed to fetch'); } });
    expect(await saveProfileToServer(down.d, job)).toEqual({ kind: 'network' });
    const unreadable = deps();
    unreadable.d.toUpload = async uri => { if (uri === 'file:a') throw new Error('blob gone'); return { uri }; };
    expect(await saveProfileToServer(unreadable.d, job)).toEqual({ kind: 'photoFailed', uri: 'file:a' });
  });

  it('저장이 실패해도 이미 올린 사진은 알려 줘서 다시 올리지 않는다', async () => {
    const { d, calls } = deps({ saveBasicProfile: async () => { throw new TypeError('Failed to fetch'); } });
    const remembered: Record<string, string> = {};
    const first = await saveProfileToServer(d, { ...job, onUploaded: (uri, id) => { remembered[uri] = id; } });
    expect(first).toEqual({ kind: 'network' });
    expect(remembered).toEqual({ 'file:a': 'new-file:a', 'file:c': 'new-file:c' });
    calls.uploads.length = 0;
    await saveProfileToServer(d, { ...job, photoIds: { ...job.photoIds, ...remembered } });
    expect(calls.uploads).toEqual([]);
  });

  it('토큰이 끝났으면 한 번 새로 받아 다시 보낸다', async () => {
    const seen: string[] = [];
    const { d } = deps({ saveBasicProfile: async (t, body) => {
      seen.push(t);
      if (t === 'tok') throw new ApiError(ErrorCode.UNAUTHORIZED, '', 401);
      return { ...body.profile, photos: [], photoIds: body.photoIds, identity: { gender: null, birthYear: null }, nextStep: 'completed' };
    } });
    d.refresh = async () => 'tok2';
    expect(await saveProfileToServer(d, job)).toMatchObject({ kind: 'ok' });
    expect(seen).toEqual(['tok', 'tok2']);
  });

  it('토큰을 새로 받지 못하면 expired', async () => {
    const { d } = deps({ uploadPhoto: async () => { throw new ApiError(ErrorCode.UNAUTHORIZED, '', 401); } });
    expect(await saveProfileToServer(d, job)).toEqual({ kind: 'expired' });
  });

  it('종교만 바꿀 때는 저장된 프로필에 종교만 바꿔 보낸다 — 지우면 동의 없이', () => {
    const saved = { ...profile, religion: { value: '불교', visible: false }, politicalView: { value: '중도', visible: false } };
    expect(religionSave(saved, null, { 'file:a': 'pa' })).toEqual({
      profile: { ...saved, religion: null }, religionConsent: false, politicalViewConsent: true, photoIds: { 'file:a': 'pa' },
    });
    expect(religionSave(saved, '천주교', {}).profile.religion).toEqual({ value: '천주교', visible: false });
    expect(religionSave(saved, '천주교', {}).religionConsent).toBe(true);
  });

  it('서버 검사 실패는 빠진 항목 이름으로', async () => {
    const { d } = deps({ saveBasicProfile: async () => { throw new ApiError(ErrorCode.PROFILE_INVALID, '', 400, { issues: ['대표 사진', '흡연'] }); } });
    expect(await saveProfileToServer(d, job)).toEqual({ kind: 'invalid', issues: ['대표 사진', '흡연'] });
  });

  it('401 은 expired', async () => {
    const { d } = deps({ saveBasicProfile: async () => { throw new ApiError(ErrorCode.UNAUTHORIZED, '', 401); } });
    expect(await saveProfileToServer(d, job)).toEqual({ kind: 'expired' });
    expect(await saveProfileToServer(deps({}, null).d, job)).toEqual({ kind: 'expired' });
  });

  it('연결 실패는 network', async () => {
    const { d } = deps({ saveBasicProfile: async () => { throw new TypeError('Network request failed'); } });
    expect(await saveProfileToServer(d, job)).toEqual({ kind: 'network' });
  });

  it('불러온 프로필의 사진은 URL→ID 표로 남는다', async () => {
    const res = await loadProfileFromServer(deps().d);
    expect(res).toMatchObject({ kind: 'ok', photoIds: { 'https://x/1': 'p1', 'https://x/2': 'p2' }, identity: { gender: 'female', birthYear: 1995 } });
    if (res.kind === 'ok') {
      expect(res.profile.photos).toEqual(['https://x/1', 'https://x/2']);
      expect(res.profile).not.toHaveProperty('photoIds');
      expect(res.profile).not.toHaveProperty('identity');
    }
  });

  it('소개 기준 저장은 기준 값만 보낸다', async () => {
    const { d, calls } = deps();
    expect(await saveCriteriaToServer(d, { ...profile, targetGender: '남성', anyAge: false, minAge: '28', maxAge: '35', meetingAreas: ['서울 마포구'], longDistance: '가까우면 좋아요' })).toBe('ok');
    expect(calls.criteria).toEqual([{ targetGender: '남성', anyAge: false, minAge: '28', maxAge: '35', meetingAreas: ['서울 마포구'], longDistance: '가까우면 좋아요' }]);
  });
});
