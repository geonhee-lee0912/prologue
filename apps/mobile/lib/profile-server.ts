import { ErrorCode, type OnboardingStep, type SignupProfile } from '@prologue/shared';
import type { IntroductionCriteria } from '../domain/introduction-criteria';
import { ApiError, type api, type IdentitySummary } from './api';

/**
 * 기본 프로필·사진·소개 기준을 서버에 저장하고 불러온다 (가입 연결 설계 6.4)
 * 사진은 기기 주소(URI)로 들고 있다가 저장할 때 아직 안 올린 것만 올린다. 올린 사진은 URI→서버 사진 ID 표로 기억한다.
 */
export type PhotoIdMap = Record<string, string>;
type UploadAsset = Parameters<typeof api.uploadPhoto>[1];

export type ProfileServerDeps = {
  getAccessToken: () => Promise<string | null>;
  api: Pick<typeof api, 'uploadPhoto' | 'saveBasicProfile' | 'getBasicProfile' | 'saveIntroductionCriteria'>;
  /** 기기 URI → 올릴 파일. 웹은 URI 를 읽어 File 로 만든다 */
  toUpload: (uri: string) => Promise<UploadAsset>;
};

type Failure = { kind: 'network' | 'expired' | 'failed' };

function failure(e: unknown): Failure {
  if (!(e instanceof ApiError)) return { kind: 'network' };
  return { kind: e.status === 401 ? 'expired' : 'failed' };
}

export type SaveProfileResult =
  | { kind: 'ok'; profile: SignupProfile; photoIds: PhotoIdMap; nextStep: OnboardingStep }
  | { kind: 'photoFailed'; uri: string }
  | { kind: 'invalid'; issues: string[] }
  | Failure;

export async function saveProfileToServer(
  deps: ProfileServerDeps,
  input: { profile: SignupProfile; religionConsent: boolean; politicalViewConsent: boolean; photoIds: PhotoIdMap },
): Promise<SaveProfileResult> {
  const token = await deps.getAccessToken();
  if (!token) return { kind: 'expired' };
  const { photos, ...profile } = input.profile;
  const ids: string[] = [];
  for (const uri of photos) {
    const known = input.photoIds[uri];
    if (known) { ids.push(known); continue; }
    let asset: UploadAsset;
    try {
      asset = await deps.toUpload(uri);
    } catch {
      return { kind: 'photoFailed', uri };
    }
    try {
      ids.push((await deps.api.uploadPhoto(token, asset)).id);
    } catch (e) {
      if (!(e instanceof ApiError)) return { kind: 'network' };
      if (e.status === 401) return { kind: 'expired' };
      return { kind: 'photoFailed', uri };
    }
  }
  try {
    const res = await deps.api.saveBasicProfile(token, {
      profile, photoIds: ids, religionConsent: input.religionConsent, politicalViewConsent: input.politicalViewConsent,
    });
    const { photoIds: _ids, identity: _identity, nextStep, ...saved } = res;
    return { kind: 'ok', profile: { ...saved, photos }, photoIds: Object.fromEntries(photos.map((uri, i) => [uri, ids[i]])), nextStep };
  } catch (e) {
    if (e instanceof ApiError && e.code === ErrorCode.PROFILE_INVALID) {
      const issues = (e.details as { issues?: unknown } | undefined)?.issues;
      return { kind: 'invalid', issues: Array.isArray(issues) ? issues.map(String) : [] };
    }
    return failure(e);
  }
}

export async function loadProfileFromServer(deps: ProfileServerDeps, signal?: AbortSignal): Promise<{ kind: 'ok'; profile: SignupProfile; photoIds: PhotoIdMap; identity: IdentitySummary } | Failure> {
  const token = await deps.getAccessToken();
  if (!token) return { kind: 'expired' };
  try {
    const { photoIds, identity, ...profile } = await deps.api.getBasicProfile(token, signal);
    return { kind: 'ok', profile, identity, photoIds: Object.fromEntries(profile.photos.map((url, i) => [url, photoIds[i]])) };
  } catch (e) {
    return failure(e);
  }
}

export async function saveCriteriaToServer(deps: ProfileServerDeps, c: IntroductionCriteria): Promise<'ok' | Failure['kind']> {
  const token = await deps.getAccessToken();
  if (!token) return 'expired';
  try {
    await deps.api.saveIntroductionCriteria(token, {
      targetGender: c.targetGender, anyAge: c.anyAge, minAge: c.minAge, maxAge: c.maxAge, meetingAreas: c.meetingAreas, longDistance: c.longDistance,
    });
    return 'ok';
  } catch (e) {
    return failure(e).kind;
  }
}
