import { useEffect, useRef } from 'react';
import { AppState as DeviceState, Platform } from 'react-native';
import { endOfLocalDay } from '../domain/time';
import { authStorage } from '../lib/auth-storage';
import { galpiUsesServer } from '../lib/galpi-server';
import { useAppStore } from '../state/app-store';

/** 서버 전달을 흉내 내는 예시 지연. 실제 상품의 추천 주기가 아니다. */
const PREVIEW_DELAY = 15_000;
const currentRecipient = () => Platform.OS === 'web' ? Promise.resolve(null) : authStorage.currentAccount().catch(() => null);

export function useIntroductionDelivery() {
  const request = useAppStore(s => s.introductionRequest);
  const criteria = useAppStore(s => s.introductionCriteria);
  const pool = useAppStore(s => s.localIntroductionPool);
  const viewer = useAppStore(s => s.localIntroductionViewer);
  const age = useAppStore(s => s.me.age);
  const taste = useAppStore(s => s.privateLetterTaste);
  const meetings = useAppStore(s => s.meetings);
  const access = useAppStore(s => s.galpiChatAccess);
  const deliver = useAppStore(s => s.deliverRequestedIntroduction);
  const requestedBy = useRef<{ id: string; account: Promise<string | null> } | null>(null);
  useEffect(() => {
    if (!request) { requestedBy.current = null; return; }
    if (requestedBy.current?.id !== request.id) requestedBy.current = { id: request.id, account: currentRecipient() };
    const owner = requestedBy.current.account;
    let timer: ReturnType<typeof setTimeout>;
    let active = true;
    const attempt = async () => {
      clearTimeout(timer);
      const [requested, current, server] = await Promise.all([owner, currentRecipient(), galpiUsesServer()]);
      // 로그인한 계정에는 예시 편지를 넣지 않는다 — 소개 엔진이 아직 없다 (소개 준비 연결 설계)
      if (!active || server) return;
      deliver(request.id, requested === current ? current : null);
      if (useAppStore.getState().introductionRequest?.id === request.id) {
        timer = setTimeout(attempt, Math.max(1, endOfLocalDay(new Date()).getTime() - Date.now() + 1));
      }
    };
    const delay = Math.max(0, request.requestedAt + PREVIEW_DELAY - Date.now());
    timer = setTimeout(attempt, delay);
    const listener = DeviceState.addEventListener('change', status => {
      if (status === 'active' && Date.now() >= request.requestedAt + PREVIEW_DELAY) attempt();
    });
    return () => { active = false; clearTimeout(timer); listener.remove(); };
  }, [request, criteria, pool, viewer, age, taste, meetings, access, deliver]);
}
