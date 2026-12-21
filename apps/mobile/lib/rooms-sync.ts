/**
 * 사람 대화방 동작을 서버 계정이면 서버로, 예시 계정이면 앱 안에서 (사람과의 대화 설계 9장).
 * 서버 계정은 대화방을 서버에서 한 번 받은 뒤(serverRooms) 대화 동작이 서버로 간다.
 * 실패하면 이유를 돌려주고, 로그인이 풀린 게 아니면 서버의 지금 대화방을 다시 받아 화면을 맞춘다.
 * 기다리는 사이 계정이 바뀌거나 로그아웃했으면 돌아온 것을 버린다 — 다른 사람의 대화가 새 계정 화면에 들어가지 않게
 */
import type {
  AppointmentDto, AppointmentResultDto, DeclineAppointmentInput, PersonMessageDto, ProposeAppointmentInput, RoomDto, RoomMessagesDto, RoomReportInput, RoomsDto, SendPersonMessageInput,
} from '@prologue/shared';
import type { MeetingProposalTarget } from '../domain/actions';
import type { MeetingDetails } from '../domain/types';
import type { GalpiFailure } from '../domain/galpi-sync';
import { useAppStore } from '../state/app-store';
import { authStorage } from './auth-storage';
import { galpiUsesServer } from './galpi-server';
import {
  acceptServerAppointment, cancelServerAppointment, declineServerAppointment, endServerRoom, fadeServerRoom, fetchRoomMessages, fetchServerRooms,
  leaveServerRoom, proposeServerAppointment, reportServerRoom, sendServerRoomMessage, type RoomServerResult,
} from './rooms-server';
import { loadRoomReads } from './room-reads';

type SyncState = {
  serverRooms: boolean;
  connections: { id: string; ended?: boolean; fetchedUpTo?: string; messages: { id: string; sending?: true; failed?: true; appointmentId?: string }[] }[];
  sendToPerson: (id: string, text: string, proposal?: MeetingDetails, target?: MeetingProposalTarget) => boolean;
  acceptMeeting: (id: string, messageId: string) => void;
  declineMeeting: (id: string, messageId: string) => void;
  cancelMeeting: (id: string, messageId: string) => void;
  showServerAppointments: (roomId: string, appointments: AppointmentDto[]) => void;
  endConnection: (id: string) => void;
  reportFadedConversation: (id: string) => void;
  leaveConnection: (id: string) => void;
  showServerRooms: (value: RoomsDto, reads?: Record<string, string>) => void;
  showServerRoom: (value: RoomDto) => void;
  showServerMessages: (roomId: string, messages: PersonMessageDto[], fetched?: boolean) => void;
  addPendingPersonMessage: (roomId: string, clientId: string, text: string) => void;
  failPersonMessage: (roomId: string, clientId: string) => void;
};

export type RoomSyncDeps = {
  state: () => SyncState;
  usesServer: () => Promise<boolean>;
  /** 지금 로그인한 계정 — 없으면 null */
  currentAccount: () => Promise<string | null>;
  /** 이 계정이 기기에 남긴 사람 대화 읽은 위치 */
  loadReads: (account: string) => Promise<Record<string, string>>;
  list: () => Promise<RoomServerResult<RoomsDto>>;
  messages: (roomId: string, after?: string) => Promise<RoomServerResult<RoomMessagesDto>>;
  send: (roomId: string, input: SendPersonMessageInput) => Promise<RoomServerResult<PersonMessageDto>>;
  end: (roomId: string) => Promise<RoomServerResult<RoomDto>>;
  faded: (roomId: string) => Promise<RoomServerResult<RoomDto>>;
  leave: (roomId: string) => Promise<RoomServerResult<void>>;
  report: (roomId: string, input: RoomReportInput) => Promise<RoomServerResult<void>>;
  propose: (roomId: string, input: ProposeAppointmentInput) => Promise<RoomServerResult<AppointmentResultDto>>;
  accept: (roomId: string, appointmentId: string) => Promise<RoomServerResult<AppointmentResultDto>>;
  decline: (roomId: string, appointmentId: string, input: DeclineAppointmentInput) => Promise<RoomServerResult<AppointmentResultDto>>;
  cancel: (roomId: string, appointmentId: string) => Promise<RoomServerResult<AppointmentResultDto>>;
  newClientId: () => string;
};

/** 보낼 번호 — 다시 보낼 때 같은 번호를 쓰려고 화면이 미리 받아 둘 수 있다 */
export function newRoomClientId() {
  return `p${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;
}

const live: RoomSyncDeps = {
  state: () => useAppStore.getState(),
  usesServer: () => galpiUsesServer(),
  currentAccount: () => authStorage.storedAccount(),
  loadReads: account => loadRoomReads(account),
  list: () => fetchServerRooms(),
  messages: (roomId, after) => fetchRoomMessages(roomId, after),
  send: (roomId, input) => sendServerRoomMessage(roomId, input),
  end: roomId => endServerRoom(roomId),
  faded: roomId => fadeServerRoom(roomId),
  leave: roomId => leaveServerRoom(roomId),
  report: (roomId, input) => reportServerRoom(roomId, input),
  propose: (roomId, input) => proposeServerAppointment(roomId, input),
  accept: (roomId, appointmentId) => acceptServerAppointment(roomId, appointmentId),
  decline: (roomId, appointmentId, input) => declineServerAppointment(roomId, appointmentId, input),
  cancel: (roomId, appointmentId) => cancelServerAppointment(roomId, appointmentId),
  newClientId: newRoomClientId,
};

export type RoomSyncResult = 'ok' | GalpiFailure;

/** 가장 최근 목록 받기·동작의 번호 — 더 새 결과가 먼저 적용됐으면 늦게 온 목록을 버린다 */
let latestRooms = 0;

const accountNow = (deps: RoomSyncDeps) => deps.currentAccount().catch(() => null);
const sameAccount = async (account: string | null, deps: RoomSyncDeps) => !!account && (await accountNow(deps)) === account;

/** 서버 계정이면 대화방을 받아 놓는다 — 친구 탭·대화 목록·대화방에 들어올 때 */
export async function refreshServerRooms(deps: RoomSyncDeps = live): Promise<void> {
  if (!(await deps.usesServer())) return;
  const ticket = ++latestRooms;
  const account = await accountNow(deps);
  // 앱을 다시 켜도 읽은 대화에 안 읽은 표시가 다시 생기지 않게 — 기기에 남긴 읽은 위치를 함께 넣는다
  const [result, reads] = await Promise.all([deps.list(), account ? deps.loadReads(account).catch(() => ({})) : {}]);
  if (result.kind !== 'ok' || ticket !== latestRooms || !(await sameAccount(account, deps)) || ticket !== latestRooms) return;
  deps.state().showServerRooms(result.value, reads);
}

/** 대화방에 들어올 때 — 목록을 먼저 받고 메시지를 받는다. 목록 전에 연 지난 대화도 기록을 받는다 (Codex 12-21) */
export async function openServerRoom(roomId: string, deps: RoomSyncDeps = live): Promise<void> {
  await refreshServerRooms(deps);
  await refreshRoomMessages(roomId, deps);
}

/**
 * 받기로 마지막에 받은 메시지 뒤의 것만 받는다 — 대화방을 열어 둔 동안 몇 초마다. 받은 적이 없으면 처음부터.
 * 보내기로 붙은 내 메시지는 기준으로 쓰지 않는다 — 그보다 먼저 서버에 남은 상대 말을 놓친다 (최종 리뷰 #1)
 */
export async function refreshRoomMessages(roomId: string, deps: RoomSyncDeps = live): Promise<void> {
  const state = deps.state();
  if (!state.serverRooms) return;
  const room = state.connections.find(c => c.id === roomId);
  const account = await accountNow(deps);
  const result = await deps.messages(roomId, room?.fetchedUpTo);
  if (!(await sameAccount(account, deps))) return;
  // 열어 둔 채 상대가 끝냈거나(ended) 대화방이 없어졌으면(차단 등) 대화방을 다시 받아 화면을 끝남으로 바꾼다 (운영자 12-21)
  if (result.kind !== 'ok') {
    if (result.reason !== 'login') await refreshServerRooms(deps);
    return;
  }
  if (result.value.messages.length > 0) deps.state().showServerMessages(roomId, result.value.messages, true);
  // 카드의 상태는 새 메시지 없이도 바뀔 수 있다(끝나 취소됨 등) — 받을 때마다 약속 목록을 씌운다. 약속은 지워지지 않아 빈 목록이면 씌울 것이 없다
  if (result.value.appointments.length > 0) deps.state().showServerAppointments(roomId, result.value.appointments);
  if (result.value.ended && room && !room.ended) await refreshServerRooms(deps);
}

/** 보내기 — 실패하면 말풍선을 실패로 두고, 다시 보낼 때는 같은 보낼 번호로 (서버에 한 통만 남는다) */
export async function sendRoomMessage(roomId: string, text: string, retryClientId?: string, deps: RoomSyncDeps = live): Promise<RoomSyncResult> {
  const state = deps.state();
  const body = text.trim();
  if (!state.serverRooms) { state.sendToPerson(roomId, text); return 'ok'; }
  if (!body) return 'ok';
  const clientId = retryClientId ?? deps.newClientId();
  const account = await accountNow(deps);
  state.addPendingPersonMessage(roomId, clientId, body);
  const result = await deps.send(roomId, { clientId, text: body });
  if (!(await sameAccount(account, deps))) return 'login';
  if (result.kind === 'ok') {
    deps.state().showServerMessages(roomId, [result.value]);
    return 'ok';
  }
  deps.state().failPersonMessage(roomId, clientId);
  // 상대가 끝냈거나 끊긴 대화라면 화면이 끝남으로 바뀌게 대화방을 다시 받는다
  if (result.reason !== 'login') await refreshServerRooms(deps);
  return result.reason;
}

async function settle<T>(account: string | null, call: Promise<RoomServerResult<T>>, deps: RoomSyncDeps, show: (value: T) => void): Promise<RoomSyncResult> {
  const result = await call;
  if (!(await sameAccount(account, deps))) return 'login';
  if (result.kind === 'ok') {
    latestRooms += 1;
    show(result.value);
    return 'ok';
  }
  if (result.reason !== 'login') await refreshServerRooms(deps);
  return result.reason;
}

/** 정중히 끝내기 — 서버가 상대에게 갈피의 말로 전한다 */
export async function endRoomOn(roomId: string, deps: RoomSyncDeps = live): Promise<RoomSyncResult> {
  const state = deps.state();
  if (!state.serverRooms) { state.endConnection(roomId); return 'ok'; }
  const account = await accountNow(deps);
  return settle(account, deps.end(roomId), deps, room => deps.state().showServerRoom(room));
}

/** 끝났어요 알리기 */
export async function reportFadedRoomOn(roomId: string, deps: RoomSyncDeps = live): Promise<RoomSyncResult> {
  const state = deps.state();
  if (!state.serverRooms) { state.reportFadedConversation(roomId); return 'ok'; }
  const account = await accountNow(deps);
  return settle(account, deps.faded(roomId), deps, room => deps.state().showServerRoom(room));
}

/** 나가기 — 서버에 남긴 뒤 이 기기에서도 지운다. 남기지 못하면 지우지 않는다 */
export async function leaveRoomOn(roomId: string, deps: RoomSyncDeps = live): Promise<RoomSyncResult> {
  const state = deps.state();
  if (!state.serverRooms) { state.leaveConnection(roomId); return 'ok'; }
  const account = await accountNow(deps);
  return settle(account, deps.leave(roomId), deps, () => deps.state().leaveConnection(roomId));
}

/** 신고 — 서버 계정만 (예시 계정은 신고 화면이 접수 표시만 남긴다) */
export async function reportRoomOn(roomId: string, input: RoomReportInput, deps: RoomSyncDeps = live): Promise<RoomSyncResult> {
  const account = await accountNow(deps);
  const result = await deps.report(roomId, input);
  if (!(await sameAccount(account, deps))) return 'login';
  return result.kind === 'ok' ? 'ok' : result.reason;
}

/** 카드 메시지 번호 → 서버 약속 번호. 모르면 null */
function appointmentOf(state: SyncState, roomId: string, messageId: string): string | null {
  return state.connections.find(c => c.id === roomId)?.messages.find(m => m.id === messageId)?.appointmentId ?? null;
}

async function settleAppointment(roomId: string, run: () => Promise<RoomServerResult<AppointmentResultDto>>, deps: RoomSyncDeps): Promise<RoomSyncResult> {
  const account = await accountNow(deps);
  return settle(account, run(), deps, value => {
    deps.state().showServerMessages(roomId, value.messages);
    deps.state().showServerAppointments(roomId, value.appointments);
  });
}

/**
 * 약속 보내기 (약속과 만남 설계 7장) — target 이 메시지 번호면 그 카드에 다른 날 제안, editPendingId 면 내 제안 고치기.
 * 서버 계정은 카드 메시지 번호를 약속 번호로 바꿔 보낸다. 예시 계정은 지금처럼 앱 안에서.
 * clientId — 화면이 한 번 만들어 다시 보낼 때도 같은 것을 넘긴다(응답만 잃은 요청이 카드를 두 장 만들지 않는다)
 */
export async function proposeOn(roomId: string, text: string, details: MeetingDetails, target?: MeetingProposalTarget, deps: RoomSyncDeps = live,
  clientId = deps.newClientId()): Promise<RoomSyncResult> {
  const state = deps.state();
  if (!state.serverRooms) return state.sendToPerson(roomId, text, details, target) ? 'ok' : 'failed';
  const targetId = typeof target === 'string' ? target : target?.editPendingId;
  const appointmentId = targetId ? appointmentOf(state, roomId, targetId) : null;
  if (targetId && !appointmentId) return 'failed';
  const input: ProposeAppointmentInput = {
    clientId, when: details.when, place: details.place,
    ...(details.address ? { address: details.address } : {}),
    ...(details.venueId ? { venueId: details.venueId } : {}),
    ...(appointmentId && typeof target === 'string' ? { replyTo: appointmentId } : {}),
    ...(appointmentId && typeof target === 'object' ? { editOf: appointmentId } : {}),
  };
  return settleAppointment(roomId, () => deps.propose(roomId, input), deps);
}

export async function acceptOn(roomId: string, messageId: string, deps: RoomSyncDeps = live): Promise<RoomSyncResult> {
  const state = deps.state();
  if (!state.serverRooms) { state.acceptMeeting(roomId, messageId); return 'ok'; }
  const appointmentId = appointmentOf(state, roomId, messageId);
  if (!appointmentId) return 'failed';
  return settleAppointment(roomId, () => deps.accept(roomId, appointmentId), deps);
}

export async function declineOn(roomId: string, messageId: string, deps: RoomSyncDeps = live): Promise<RoomSyncResult> {
  const state = deps.state();
  if (!state.serverRooms) { state.declineMeeting(roomId, messageId); return 'ok'; }
  const appointmentId = appointmentOf(state, roomId, messageId);
  if (!appointmentId) return 'failed';
  return settleAppointment(roomId, () => deps.decline(roomId, appointmentId, { clientId: deps.newClientId() }), deps);
}

/** 확정 약속 취소 — messageId 는 확정된 카드의 메시지 번호(만남의 proposalId) */
export async function cancelOn(roomId: string, messageId: string, deps: RoomSyncDeps = live): Promise<RoomSyncResult> {
  const state = deps.state();
  if (!state.serverRooms) { state.cancelMeeting(roomId, messageId); return 'ok'; }
  const appointmentId = appointmentOf(state, roomId, messageId);
  if (!appointmentId) return 'failed';
  return settleAppointment(roomId, () => deps.cancel(roomId, appointmentId), deps);
}
