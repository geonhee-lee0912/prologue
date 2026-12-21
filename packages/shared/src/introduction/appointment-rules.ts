/**
 * 약속 규칙 — 서버가 쓰는 순수 판정. 앱 예시 계정의 domain/actions.ts(sendToPerson·acceptMeeting·declineMeeting·
 * cancelMeeting·endConnection)와 같은 규칙이다 (약속과 만남 설계 6장)
 */
import type { AppointmentStatusDto } from './appointments';

export interface AppointmentState {
  id: string;
  proposerId: string;
  when: Date;
  place: string;
  address?: string | null;
  status: AppointmentStatusDto;
  replyToId?: string | null;
  revisionOfId?: string | null;
}

export type AppointmentRefusal = 'past' | 'blank' | 'unchanged' | 'notAnswerable' | 'notEditable' | 'goneConfirmed' | 'notConfirmed';
type Refused = { ok: false; reason: AppointmentRefusal };

const isPending = (a: AppointmentState | undefined, now: Date): a is AppointmentState => !!a && a.status === 'pending' && a.when > now;
const canAnswer = (a: AppointmentState | undefined, userId: string, now: Date) => isPending(a, now) && a.proposerId !== userId;
const canEdit = (a: AppointmentState | undefined, userId: string, now: Date) => isPending(a, now) && a.proposerId === userId;
const confirmedAhead = (a: AppointmentState | undefined, now: Date) => !!a && a.status === 'confirmed' && a.when > now;

export function planPropose(
  list: AppointmentState[],
  userId: string,
  input: { when: Date; place: string; address?: string; replyTo?: string; editOf?: string },
  now: Date,
): { ok: true; revisionOf?: string; replace: string[] } | Refused {
  if (!(input.when > now)) return { ok: false, reason: 'past' };
  const place = input.place.trim();
  if (!place) return { ok: false, reason: 'blank' };
  const targetId = input.editOf ?? input.replyTo;
  const original = targetId ? list.find((a) => a.id === targetId) : undefined;
  const byId = (id?: string | null) => list.find((a) => a.id === id);
  const changingConfirmed = !input.editOf && confirmedAhead(original, now);
  if (input.editOf && !canEdit(original, userId, now)) return { ok: false, reason: 'notEditable' };
  if (!input.editOf && input.replyTo && !changingConfirmed && !canAnswer(original, userId, now)) return { ok: false, reason: 'notAnswerable' };
  const revisionOf = changingConfirmed ? original!.id : original?.revisionOfId ?? undefined;
  if (revisionOf && !confirmedAhead(byId(revisionOf), now)) return { ok: false, reason: 'goneConfirmed' };
  if (original && +original.when === +input.when && original.place === place && (original.address ?? undefined) === (input.address ?? undefined)) {
    return { ok: false, reason: 'unchanged' };
  }
  const replace = list
    .filter((a) => (revisionOf && a.revisionOfId === revisionOf && a.status === 'pending') || (a === original && !changingConfirmed))
    .map((a) => a.id);
  return { ok: true, ...(revisionOf ? { revisionOf } : {}), replace };
}

export function planAccept(list: AppointmentState[], userId: string, id: string, now: Date): { ok: true; replace: string[] } | Refused {
  const target = list.find((a) => a.id === id);
  if (!canAnswer(target, userId, now)) return { ok: false, reason: 'notAnswerable' };
  if (target!.revisionOfId) {
    if (!confirmedAhead(list.find((a) => a.id === target!.revisionOfId), now)) return { ok: false, reason: 'goneConfirmed' };
    return { ok: true, replace: [target!.revisionOfId] };
  }
  return { ok: true, replace: [] };
}

export function planDecline(list: AppointmentState[], userId: string, id: string, now: Date): { ok: true; isRevision: boolean } | Refused {
  const target = list.find((a) => a.id === id);
  if (!canAnswer(target, userId, now)) return { ok: false, reason: 'notAnswerable' };
  return { ok: true, isRevision: !!target!.revisionOfId };
}

/** 확정된 앞으로의 약속 — 둘 중 누구나. 답 기다리는 그 변경 제안도 함께 */
export function planCancel(list: AppointmentState[], id: string, now: Date): { ok: true; cancel: string[] } | Refused {
  const target = list.find((a) => a.id === id);
  if (!confirmedAhead(target, now)) return { ok: false, reason: 'notConfirmed' };
  return { ok: true, cancel: [id, ...list.filter((a) => a.revisionOfId === id && a.status === 'pending').map((a) => a.id)] };
}

/** 대화가 끝나거나 끊길 때 — 앞으로의 확정 약속과 답 기다리는 제안. 지난 약속은 남긴다 */
export function toCancelOnEnd(list: AppointmentState[], now: Date): string[] {
  return list.filter((a) => a.status === 'pending' || confirmedAhead(a, now)).map((a) => a.id);
}
