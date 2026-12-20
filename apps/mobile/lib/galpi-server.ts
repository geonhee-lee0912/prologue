/**
 * 갈피 서버 연결 — 첫 만남(`/galpi/start`), 말하기·건너뛰기(`POST /galpi/messages`), 버튼 답(`POST /galpi/messages/:id/answer`),
 * 갈피의 답 가져오기(`GET /galpi/messages?after=`·`/galpi/status`). 결과마다 입력 상태(input)를 함께 준다.
 * 갈피의 답은 보낸 응답에 오지 않는다 — 서버가 텀 뒤에 만들고, 화면이 쓰는 중인 동안 가져온다.
 * 로그인 토큰이 없으면 서버를 부르지 않는다(미리보기·로그인 전은 앱 안의 예시 대사로 돈다).
 * 이 파일의 함수는 throw 하지 않는다 — 실패는 이유로 돌려준다
 */
import { ErrorCode, GALPI_SKIP_TEXT, type GalpiMessageDto, type GalpiStatusDto, type GalpiTurnResultDto } from '@prologue/shared';
import type { GalpiFailure, GalpiServerResult } from '../domain/galpi-sync';
import type { GalpiMessage } from '../domain/types';
import { ApiError, api } from './api';
import { authStorage } from './auth-storage';

type Deps = {
  getAccessToken: () => Promise<string | null>;
  start: (token: string) => Promise<GalpiTurnResultDto>;
  send: (token: string, input: { text: string; clientId: string; skipped?: boolean }) => Promise<GalpiTurnResultDto>;
  status: (token: string) => Promise<GalpiStatusDto>;
  after: (token: string, after: string) => Promise<GalpiTurnResultDto>;
  answer: (token: string, messageId: string, key: string) => Promise<GalpiTurnResultDto>;
};

const live: Deps = {
  getAccessToken: authStorage.getAccessToken,
  start: token => api.galpiStart(token),
  send: (token, input) => api.galpiSend(token, input),
  status: token => api.galpiStatus(token),
  after: (token, after) => api.galpiAfter(token, after),
  answer: (token, messageId, key) => api.galpiAnswer(token, messageId, key),
};

export function galpiFailure(error: unknown): GalpiFailure {
  if (!(error instanceof ApiError)) return 'failed';
  if (error.status === 401) return 'login';
  if (error.code === ErrorCode.GALPI_DAILY_LIMIT) return 'limit';
  if (error.status === 429) return 'tooFast';
  switch (error.code) {
    case ErrorCode.IDENTITY_VERIFICATION_REQUIRED: return 'identity';
    case ErrorCode.AI_CONSENT_REQUIRED: return 'consent';
    case ErrorCode.ACCOUNT_SUSPENDED:
    case ErrorCode.ACCOUNT_WITHDRAWN: return 'blocked';
    default: return 'failed';
  }
}

/** 서버의 말을 앱의 말로. 갈피가 건넨 버튼(quickReply)은 말에 붙여 둔다 */
export function fromServer(m: GalpiMessageDto): GalpiMessage | null {
  // 편지가 왔다는 카드 — 편지 내용은 편지 API 로 따로 받는다 (소개 엔진과 편지 설계 6장)
  if (m.kind === 'letter') return m.letterId ? { id: m.id, kind: 'letter', from: 'galpi', letterId: m.letterId, at: m.at } : null;
  if (m.kind === 'emoticon') {
    return m.from === 'galpi' && m.expression ? { id: m.id, kind: 'emoticon', from: 'galpi', expression: m.expression, at: m.at } : null;
  }
  return { id: m.id, kind: 'text', from: m.from, text: m.text ?? '', ...(m.quickReply ? { quickReply: m.quickReply } : {}), at: m.at };
}

const toApp = (result: GalpiTurnResultDto) =>
  (result?.messages ?? []).map(fromServer).filter((m): m is GalpiMessage => m !== null);

/** 서버에 이을지 — 토큰이 있으면 서버, 없으면 앱 안의 예시 */
export async function galpiUsesServer(deps: Pick<Deps, 'getAccessToken'> = live): Promise<boolean> {
  try {
    return !!(await deps.getAccessToken());
  } catch {
    return false;
  }
}

/**
 * 첫 만남 — 처음이면 첫 인사가 생기고, 이미 만났으면 최근 대화를 돌려받는다(이어가기). 기다리는 답이 있으면 writing.
 * 가져오기와 같은 까닭으로 상태를 먼저 본다 — 쓰는 중이 아니라고 본 뒤에 읽은 기록에는 그 답이 들어 있다
 */
export async function openGalpi(deps: Deps = live): Promise<GalpiServerResult> {
  try {
    const token = await deps.getAccessToken();
    if (!token) return { kind: 'failed', reason: 'login' };
    const { writing, input, introReady } = await deps.status(token);
    return { kind: 'ok', messages: toApp(await deps.start(token)), writing, input, introReady };
  } catch (error) {
    return { kind: 'failed', reason: galpiFailure(error) };
  }
}

/**
 * 말하기 — 내 말을 저장하고 갈피가 쓰는 중인지 돌려준다. clientId 는 보내는 중인 말의 id — 다시 보내기도 같은 값이라
 * 응답만 끊겼던 말이 두 번 저장되지 않는다. 첫 인사 전이라고 하면(409) 첫 만남을 연 뒤 한 번만 다시 보낸다
 */
export function sendToGalpiServer(text: string, clientId: string, deps: Deps = live): Promise<GalpiServerResult> {
  return send({ text, clientId }, deps);
}

/** 건너뛰기 — "다른 얘기 할래요". 서버가 정해진 말로 저장하고 갈피가 다른 이야기를 꺼낸다 (에이전트 설계 8장) */
export function skipOnGalpiServer(clientId: string, deps: Deps = live): Promise<GalpiServerResult> {
  return send({ text: GALPI_SKIP_TEXT, clientId, skipped: true }, deps);
}

async function send(input: { text: string; clientId: string; skipped?: boolean }, deps: Deps): Promise<GalpiServerResult> {
  try {
    const token = await deps.getAccessToken();
    if (!token) return { kind: 'failed', reason: 'login' };
    try {
      const sent = await deps.send(token, input);
      return { kind: 'ok', messages: toApp(sent), writing: sent.status?.writing, input: sent.status?.input, introReady: sent.status?.introReady };
    } catch (error) {
      if (!(error instanceof ApiError && error.code === ErrorCode.GALPI_NOT_STARTED)) throw error;
      const opened = toApp(await deps.start(token));
      const sent = await deps.send(token, input);
      return { kind: 'ok', messages: [...opened, ...toApp(sent)], writing: sent.status?.writing, input: sent.status?.input, introReady: sent.status?.introReady };
    }
  } catch (error) {
    return { kind: 'failed', reason: galpiFailure(error) };
  }
}

/**
 * 갈피의 답 가져오기 — 상태를 먼저 보고 그다음 마지막으로 받은 말(after) 뒤를 읽는다.
 * 서버는 답을 저장하면서 쓰는 중을 끄므로, 쓰는 중이 아니라고 본 뒤에 읽은 말에는 그 답이 들어 있다
 */
export async function pollGalpi(after: string, deps: Deps = live): Promise<GalpiServerResult> {
  try {
    const token = await deps.getAccessToken();
    if (!token) return { kind: 'failed', reason: 'login' };
    const { writing, input, introReady } = await deps.status(token);
    return { kind: 'ok', messages: toApp(await deps.after(token, after)), writing, input, introReady };
  } catch (error) {
    return { kind: 'failed', reason: galpiFailure(error) };
  }
}

/**
 * 버튼 답 — 선택지는 고른 말(갈피의 반응은 텀 뒤), 조건 허락·실용 정보·말 놓기는 내 말과 갈피의 받는 말이 온다.
 * "직접 말할래요"·구독 이야기는 말 없이 끝난다. 이미 답했다고 하면(다른 기기·응답을 못 받은 재시도) 답한 것으로 보고,
 * 서버에 저장된 그 질문 뒤의 말과 상태를 바로 가져온다 — 고른 말·갈피의 답이 다시 열 때까지 숨지 않게 (PR #17 Codex)
 */
export async function answerOnGalpiServer(messageId: string, key: string, deps: Deps = live): Promise<GalpiServerResult> {
  try {
    const token = await deps.getAccessToken();
    if (!token) return { kind: 'failed', reason: 'login' };
    const answered = await deps.answer(token, messageId, key);
    const result: GalpiServerResult = { kind: 'ok', messages: toApp(answered),
      ...(answered.status ? { writing: answered.status.writing, input: answered.status.input, introReady: answered.status.introReady } : {}) };
    // 선택지 답인데 쓰는 중이 아니라면 그 사이 답이 끝났을 수 있다 — 화면은 쓰는 중일 때만 가져오므로 여기서 한 번 가져온다 (PR #17 Codex)
    if (answered.status && !answered.status.writing) {
      const fetched = await pollGalpi(messageId, deps);
      const have = new Set(result.messages.map(m => m.id));
      if (fetched.kind === 'ok') return { ...fetched, messages: [...result.messages, ...fetched.messages.filter(m => !have.has(m.id))] };
    }
    return result;
  } catch (error) {
    if (error instanceof ApiError && error.code === ErrorCode.QUICK_REPLY_INVALID && error.status === 409) return answeredElsewhere(messageId, deps);
    return { kind: 'failed', reason: galpiFailure(error) };
  }
}

/** 이미 답한 버튼 — 가져오기가 실패해도 답한 것으로 본다(다음에 열 때 서버 기록으로 맞춰진다) */
async function answeredElsewhere(messageId: string, deps: Deps): Promise<GalpiServerResult> {
  const fetched = await pollGalpi(messageId, deps);
  return fetched.kind === 'ok' ? fetched : { kind: 'ok', messages: [] };
}
