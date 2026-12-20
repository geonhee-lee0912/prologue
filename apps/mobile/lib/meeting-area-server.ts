/**
 * 갈피가 묻는 만날 지역 확인을 서버로 (소개 준비 연결 설계).
 * 순서: 기기에 소개 기준 저장 → 서버에 소개 기준 저장 → 지역 확인 버튼 답 → 갈피의 준비 끝 말.
 * 서버는 저장된 만날 지역이 비어 있으면 버튼 답을 거절하므로, 기준 저장이 성공해야 답한다
 */
import { savedCriteria, type IntroductionCriteria } from '../domain/introduction-criteria';
import type { GalpiServerResult } from '../domain/galpi-sync';
import { openServerAreaCard } from '../domain/galpi-quick-reply';
import type { GalpiMessage } from '../domain/types';
import { answerOnGalpiServer } from './galpi-server';
import { liveProfileDeps } from './profile-server-live';
import { loadProfileWithin, saveCriteriaToServer } from './profile-server';
import { useAppStore } from '../state/app-store';

export type AreaDeps = {
  save: (criteria: IntroductionCriteria) => void;
  sync: (criteria: IntroductionCriteria) => Promise<string>;
  mark: (messageId: string, key: string | null) => void;
  answer: (messageId: string) => Promise<GalpiServerResult>;
  add: (messages: GalpiMessage[]) => void;
  ready: () => void;
};

const live: AreaDeps = {
  save: criteria => useAppStore.getState().saveIntroductionCriteria(criteria),
  sync: criteria => saveCriteriaToServer(liveProfileDeps, criteria),
  mark: (id, key) => useAppStore.getState().markGalpiQuickReply(id, key),
  answer: id => answerOnGalpiServer(id, 'confirm'),
  add: messages => useAppStore.getState().addServerGalpi(messages),
  ready: () => useAppStore.getState().setIntroReady(true),
};

export async function confirmAreasOnServer(messageId: string, criteria: IntroductionCriteria, deps: AreaDeps = live): Promise<'ok' | 'failed'> {
  if (!criteria.meetingAreas.length) return 'failed';
  deps.save(criteria);
  if (await deps.sync(criteria) !== 'ok') return 'failed';
  deps.mark(messageId, 'confirm');
  const result = await deps.answer(messageId);
  if (result.kind === 'failed') {
    deps.mark(messageId, null);
    return 'failed';
  }
  deps.add(result.messages);
  // 지역 확인 답에는 상태가 없다 — 돌아온 준비 끝 말로 안다. 이미 답해 다시 가져온 경우는 상태로 안다
  if (result.introReady || result.messages.some(m => m.kind === 'text' && m.quickReply?.type === 'intro_ready')) deps.ready();
  return 'ok';
}

export type CardDeps = AreaDeps & {
  /** 앱이 받아 둔 소개 기준 — 서버 프로필을 아직 못 받았으면(시작 화면을 건너뜀) null */
  current: () => IntroductionCriteria | null;
  /** 서버 프로필을 받아 앱에 넣고 그 소개 기준을 준다 — 못 받으면 null */
  hydrate: () => Promise<IntroductionCriteria | null>;
};

/** 프로필 읽기를 기다리는 시간 — 시작 화면과 같은 짧은 상한 */
const PROFILE_LOAD_MS = 5_000;

function storeCriteria(): IntroductionCriteria | null {
  const state = useAppStore.getState();
  return state.introductionCriteria || state.signupProfile ? savedCriteria(state) : null;
}

const liveCard: CardDeps = {
  ...live,
  current: storeCriteria,
  hydrate: async () => {
    const loaded = await loadProfileWithin(liveProfileDeps, PROFILE_LOAD_MS);
    if (loaded.kind !== 'ok') return null;
    useAppStore.getState().loadServerProfile(loaded.profile, loaded.photoIds, loaded.identity);
    return storeCriteria();
  },
};

/** 카드에서 고른 지역만 바꾼다 — 나머지 기준(상대 성별·나이·먼 거리)은 앱이 받아 둔 값, 없으면 서버에서 먼저 받는다.
 *  빈 기준으로 서버의 기준을 덮어쓰지 않는다 */
export async function confirmCardAreas(messageId: string, areas: string[], deps: CardDeps = liveCard): Promise<'ok' | 'failed'> {
  const base = deps.current() ?? await deps.hydrate().catch(() => null);
  if (!base) return 'failed';
  return confirmAreasOnServer(messageId, { ...base, meetingAreas: areas }, deps);
}

/** 앱이 서버 프로필을 아직 못 받았으면 받아 둔다 — 카드가 확인한 지역을 맞게 보이도록 */
export function hydrateCriteriaIfMissing(): void {
  if (!storeCriteria()) void liveCard.hydrate().catch(() => null);
}

/** 소개 기준 화면에서 만날 지역을 바꿔 저장할 때 함께 확인할 열린 카드 — 앱 안의 예시가 그 저장을 카드 확인으로 치는 것과 같게 */
export function areaCardToConfirm(messages: readonly GalpiMessage[], prior: readonly string[], next: readonly string[]): string | null {
  const card = openServerAreaCard(messages);
  if (!card || !next.length) return null;
  const changed = next.length !== prior.length || next.some(area => !prior.includes(area));
  return changed ? card.id : null;
}
