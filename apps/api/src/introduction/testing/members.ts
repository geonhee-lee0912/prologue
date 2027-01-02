import type { PushMessage, PushProvider, PushSendResult } from '@prologue/shared';
import type { FakePrisma, FakeUserInput } from '../../galpi/testing/fake-prisma';

/** 소개 시험에서 같이 쓰는 사람 만들기 */

/** 한국 시간 2026-12-(day) h시 — 21일이 월요일 */
export const kst = (h: number, day = 21, m = 0) => new Date(Date.UTC(2026, 11, day, h - 9, m));

export class RecordingPush implements PushProvider {
  readonly sent: PushMessage[] = [];
  async send(message: PushMessage): Promise<PushSendResult> {
    this.sent.push(message);
    return { id: 'p', status: 'ok' };
  }
}

export interface ReadyOptions extends Partial<FakeUserInput> {
  readyAt?: Date;
  known?: boolean;
  introReady?: boolean;
  photo?: 'approved' | 'rejected' | 'none';
}

/** 소개를 받을 준비가 끝난 사람 */
export async function ready(db: FakePrisma, id: string, opts: ReadyOptions = {}) {
  const { readyAt = kst(9, 10), known = true, introReady = true, photo = 'approved', ...user } = opts;
  db.addUser({ id, displayName: `실명${id}`, meetingAreas: ['서울'], ...user });
  await db.galpiState.create({ data: { userId: id, firstMeetingAt: kst(9, 1), knownAt: known ? readyAt : null } });
  if (introReady) {
    await db.galpiMessage.create({ data: { userId: id, sender: 'galpi', content: '소개 준비', quickReply: { type: 'intro_ready' }, createdAt: readyAt } });
  }
  if (photo !== 'none') await db.photo.create({ data: { userId: id, isMain: true, storageKey: `k/${id}`, reviewStatus: photo } });
  await db.wikiClaim.create({ data: { userId: id, page: 'now', text: "요즘 주말마다 걷는다" } });
  await db.pushToken.upsert({ where: { userId: id }, create: { userId: id, token: `tok-${id}` }, update: {} });
}

export const her = (over: ReadyOptions = {}): ReadyOptions => ({ gender: 'female', targetGender: 'male', ...over });
export const him = (over: ReadyOptions = {}): ReadyOptions => ({ gender: 'male', targetGender: 'female', ...over });
