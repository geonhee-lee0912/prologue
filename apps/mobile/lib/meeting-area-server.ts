/**
 * 갈피가 묻는 만날 지역 확인을 서버로 (소개 준비 연결 설계).
 * 순서: 기기에 소개 기준 저장 → 서버에 소개 기준 저장 → 지역 확인 버튼 답 → 갈피의 준비 끝 말.
 * 서버는 저장된 만날 지역이 비어 있으면 버튼 답을 거절하므로, 기준 저장이 성공해야 답한다
 */
import type { IntroductionCriteria } from '../domain/introduction-criteria';
import type { GalpiServerResult } from '../domain/galpi-sync';
import { openServerAreaCard } from '../domain/galpi-quick-reply';
import type { GalpiMessage } from '../domain/types';
import { answerOnGalpiServer } from './galpi-server';
import { liveProfileDeps } from './profile-server-live';
import { saveCriteriaToServer } from './profile-server';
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

/** 소개 기준 화면에서 만날 지역을 바꿔 저장할 때 함께 확인할 열린 카드 — 앱 안의 예시가 그 저장을 카드 확인으로 치는 것과 같게 */
export function areaCardToConfirm(messages: readonly GalpiMessage[], prior: readonly string[], next: readonly string[]): string | null {
  const card = openServerAreaCard(messages);
  if (!card || !next.length) return null;
  const changed = next.length !== prior.length || next.some(area => !prior.includes(area));
  return changed ? card.id : null;
}
