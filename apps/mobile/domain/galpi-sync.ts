/** 갈피 서버와 주고받은 결과를 대화방 상태에 넣는 규칙 — 서버 호출은 lib/galpi-server.ts */
import type { GalpiInputState } from '@prologue/shared';
import type { GalpiMessage } from './types';

/** 실패 이유 — 화면이 안내 문구와 다음 행동을 고른다 */
export type GalpiFailure = 'login' | 'identity' | 'consent' | 'blocked' | 'tooFast' | 'limit' | 'failed';
/**
 * writing: 갈피가 답을 쓰는 중 — 화면이 '쓰는 중'을 보이고 답을 가져온다.
 * input: 지금 말할 수 있는지(에이전트 설계 9장) — 화면이 입력창을 고른다. 둘 다 모르면 비어 있다
 */
/** introReady: 만날 지역을 확인해 첫 소개 준비를 마쳤다 — 상태에서 온다 (소개 준비 연결 설계) */
export type GalpiServerResult = { kind: 'ok'; messages: GalpiMessage[]; writing?: boolean; input?: GalpiInputState; introReady?: boolean }
  | { kind: 'failed'; reason: GalpiFailure };

/** 실패 안내 — 갈피의 말이 아니라 앱의 안내라 해요체 */
export const GALPI_FAILURE_TEXT: Record<GalpiFailure, string> = {
  login: '로그인이 풀렸어요. 다시 로그인해 주세요.',
  identity: '본인인증을 마치면 갈피와 이야기할 수 있어요.',
  consent: '갈피와 이야기하려면 민감정보 처리 동의가 필요해요.',
  blocked: '지금은 이 계정으로 갈피와 이야기할 수 없어요.',
  tooFast: '조금 천천히 보내 주세요.',
  limit: '오늘 나눌 수 있는 이야기는 여기까지예요. 내일 이어서 해요.',
  failed: '갈피에게 닿지 못했어요. 연결을 확인해 주세요.',
};

/** 실패를 풀러 갈 곳 — 다시 시도로 풀리는 실패와 갈 곳이 없는 실패는 없다 */
export const GALPI_FAILURE_ACTION: Partial<Record<GalpiFailure, { label: string; href: '/a03-login?mode=login' | '/my/j03-verifications' }>> = {
  login: { label: '로그인', href: '/a03-login?mode=login' },
  identity: { label: '본인인증 하기', href: '/my/j03-verifications' },
};

/**
 * 갈피가 쓰는 중일 때 답을 가져오는 간격 — 한 번에 상태·말 두 요청이라 분당 30번, 서버 전역 제한(분당 60) 안이다.
 * 대화방이 열려 있는 동안만 가져온다. 닫혀 있을 때 늦은 답은 서버가 알림으로 알린다
 */
export const GALPI_POLL_MS = 4_000;

/** 다시 보내도 소용없는 실패 — 로그인·본인인증·동의·계정 상태를 먼저 풀어야 한다 */
export const retryable = (reason: GalpiFailure) => reason === 'failed' || reason === 'tooFast';

/** 다음에 가져올 자리 — 서버에서 받은 글·표정 중 가장 늦은 것. 앱이 놓은 카드·보내는 중인 말은 자리가 아니다 */
export function latestServerId(messages: GalpiMessage[]): string | null {
  let latest: GalpiMessage | null = null;
  for (const m of messages) {
    if ((m.kind === 'text' || m.kind === 'emoticon') && !m.id.startsWith('local-') && (!latest || m.at >= latest.at)) latest = m;
  }
  return latest?.id ?? null;
}

/**
 * 서버의 말을 대화방에 넣는다.
 * replace: 첫 만남·다시 열기 — 글·표정은 서버 것으로 바꾸고, 앱이 놓는 카드(편지·지역 확인 등)는 둔다.
 * 아니면 보낸 결과를 덧붙인다(같은 말은 한 번만)
 */
export function mergeServerMessages(local: GalpiMessage[], server: GalpiMessage[], replace: boolean): GalpiMessage[] {
  const kept = replace ? local.filter(m => m.kind !== 'text' && m.kind !== 'emoticon') : local;
  const ids = new Set(kept.map(m => m.id));
  const added = server.filter(m => !ids.has(m.id) && ids.add(m.id));
  return [...kept, ...added].sort((a, b) => a.at.localeCompare(b.at));
}
