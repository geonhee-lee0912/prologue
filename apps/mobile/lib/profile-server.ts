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
  /** 접근 토큰이 끝났을 때 갱신 토큰으로 새로 받는다. 못 받으면 null */
  refresh: () => Promise<string | null>;
  api: Pick<typeof api, 'uploadPhoto' | 'deletePhoto' | 'saveBasicProfile' | 'getBasicProfile' | 'saveIntroductionCriteria'>;
  /** 기기 URI → 올릴 파일. 웹은 URI 를 읽어 File 로 만든다 */
  toUpload: (uri: string) => Promise<UploadAsset>;
};

type Failure = { kind: 'network' | 'expired' | 'failed' };

/** 진행 중인 호출이 있으면 그 결과를 같이 기다린다 — 갱신 토큰은 쓰면 바뀌어서 동시에 두 번 쓰면 하나가 실패한다 */
export function onlyOneAtATime<T>(fn: () => Promise<T>): () => Promise<T> {
  let running: Promise<T> | null = null;
  return () => {
    running ??= fn().finally(() => { running = null; });
    return running;
  };
}

/** 401 이면 토큰을 한 번 새로 받아 다시 부른다 — 긴 작성 화면에서 15분 토큰이 끝나도 입력을 잃지 않게 */
async function withToken<T>(deps: ProfileServerDeps, token: { current: string }, call: (token: string) => Promise<T>): Promise<T> {
  try {
    return await call(token.current);
  } catch (e) {
    if (!(e instanceof ApiError) || e.status !== 401) throw e;
    const next = await deps.refresh();
    if (!next) throw e;
    token.current = next;
    return call(next);
  }
}

function failure(e: unknown): Failure {
  if (!(e instanceof ApiError)) return { kind: 'network' };
  return { kind: e.status === 401 ? 'expired' : 'failed' };
}

export type SaveProfileResult =
  | { kind: 'ok'; profile: SignupProfile; photoIds: PhotoIdMap; nextStep: OnboardingStep }
  | { kind: 'photoFailed'; uri: string }
  | { kind: 'invalid'; issues: string[] }
  | Failure;

export type SaveProfileInput = { profile: SignupProfile; religionConsent: boolean; politicalViewConsent: boolean; photoIds: PhotoIdMap };

/** 수정 화면의 종교 칸만 바꿀 때 — 저장된 프로필에 종교만 바꿔 보낸다. 지우면 동의 없이 보내 서버가 칸을 지운다 */
export function religionSave(saved: SignupProfile, religion: string | null, photoIds: PhotoIdMap): SaveProfileInput {
  return {
    profile: { ...saved, religion: religion ? { value: religion, visible: false } : null },
    religionConsent: !!religion, politicalViewConsent: !!saved.politicalView, photoIds,
  };
}

export async function saveProfileToServer(
  deps: ProfileServerDeps,
  input: SaveProfileInput & {
    /** 사진 하나를 올릴 때마다 — 저장이 실패해도 다음 시도에서 다시 올리지 않게 바로 기억한다 */
    onUploaded?: (uri: string, id: string) => void;
    /** 화면에서 뺀 사진을 서버에서 지웠을 때 — 기억한 표에서 뺀다 */
    onRemoved?: (uri: string) => void;
  },
): Promise<SaveProfileResult> {
  const first = await deps.getAccessToken();
  if (!first) return { kind: 'expired' };
  const token = { current: first };
  const { photos, ...profile } = input.profile;
  // 새 사진을 올리기 전에 화면에서 뺀 사진부터 지운다 — 서버의 사진 수 상한(6장)이 뺀 사진까지 세기 때문이다
  if (photos.some(uri => !input.photoIds[uri])) {
    for (const [uri, id] of Object.entries(input.photoIds)) {
      if (photos.includes(uri)) continue;
      try {
        await withToken(deps, token, t => deps.api.deletePhoto(t, id));
      } catch (e) {
        if (!(e instanceof ApiError && e.status === 404)) return failure(e);
      }
      input.onRemoved?.(uri);
    }
  }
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
      const { id } = await withToken(deps, token, t => deps.api.uploadPhoto(t, asset));
      ids.push(id);
      input.onUploaded?.(uri, id);
    } catch (e) {
      if (!(e instanceof ApiError)) return { kind: 'network' };
      if (e.status === 401) return { kind: 'expired' };
      return { kind: 'photoFailed', uri };
    }
  }
  try {
    const res = await withToken(deps, token, t => deps.api.saveBasicProfile(t, {
      profile, photoIds: ids, religionConsent: input.religionConsent, politicalViewConsent: input.politicalViewConsent,
    }));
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

/**
 * 스플래시용 — 가입 상태 읽기와 따로 시간을 잰다. 늦으면 읽기를 멈추고 network 로 끝내 기기 값으로 들어가게 한다.
 * parent 가 멈추면(화면을 떠나면) 같이 멈춘다
 */
export async function loadProfileWithin(deps: ProfileServerDeps, ms: number, parent?: AbortSignal): ReturnType<typeof loadProfileFromServer> {
  const controller = new AbortController();
  const stop = () => controller.abort();
  parent?.addEventListener('abort', stop);
  const timer = setTimeout(stop, ms);
  try {
    return await loadProfileFromServer(deps, controller.signal);
  } finally {
    clearTimeout(timer);
    parent?.removeEventListener('abort', stop);
  }
}

export async function saveCriteriaToServer(deps: ProfileServerDeps, c: IntroductionCriteria): Promise<'ok' | Failure['kind']> {
  const first = await deps.getAccessToken();
  if (!first) return 'expired';
  try {
    await withToken(deps, { current: first }, token => deps.api.saveIntroductionCriteria(token, {
      targetGender: c.targetGender, anyAge: c.anyAge, minAge: c.minAge, maxAge: c.maxAge, meetingAreas: c.meetingAreas, longDistance: c.longDistance,
    }));
    return 'ok';
  } catch (e) {
    return failure(e).kind;
  }
}
