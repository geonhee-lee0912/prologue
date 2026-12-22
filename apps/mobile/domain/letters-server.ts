/**
 * 서버 편지 → 앱 편지 (소개 엔진과 편지 설계 6장). 한 쌍 편지라 후보는 한 명이고 이미 골라져 있다.
 * 서버는 둘 다 공개를 허락하기 전에는 상대 이름·사진을 보내지 않는다 — 앱도 그 전에는 비워 둔다.
 * 상대의 내부 ID 는 오지 않는다. 앱 안에서는 고정 자리 이름(SERVER_PARTNER)으로 부른다
 */
import type { LetterDto } from '@prologue/shared';
import type { AppState, Letter, LetterProfile, LetterStatus, OwnLetterStory } from './types';

export const SERVER_PARTNER = 'partner';

function statusOf(dto: LetterDto): LetterStatus {
  switch (dto.status) {
    case 'connected': return 'connected';
    case 'passed': return 'passed';
    case 'partnerPassed': return 'partnerDeclined';
    case 'expired':
    case 'ended': return 'expired';
    case 'open':
      if (dto.myAnswer === 'accept') return 'acceptedWaiting';
      if (dto.mySharing && dto.partnerSharing) return 'profileOpen';
      return dto.mySharing ? 'sharingRequested' : 'open';
  }
}

function profileOf(partner: NonNullable<LetterDto['partner']>, why: string): LetterProfile {
  const [photoUri = null, ...additionalPhotoUris] = partner.photoUrls;
  return {
    name: partner.name,
    photoUri,
    additionalPhotoUris,
    age: partner.age,
    area: partner.area,
    practical: partner.practical,
    badges: partner.badges,
    allowedConditions: partner.allowedConditions,
    approvedStoryParagraphs: partner.stories,
    why,
    ...(partner.leadWithStory ? { leadWithStory: true } : {}),
  };
}

/** 소개 이유, 그리고 선호에서 벗어난 점이 있으면 다음 단락에 솔직한 한 줄 — 서버는 받는 사람에게만 보낸다 (컨셉 v2 6장) */
const reasonText = (dto: LetterDto) => [dto.why, dto.offPreference].filter(Boolean).join('\n\n') || undefined;

export function letterFromServer(dto: LetterDto): Letter {
  return {
    id: dto.id,
    candidates: [{ id: SERVER_PARTNER, storyLine: '', introductionReason: reasonText(dto) }],
    chosenCandidateId: SERVER_PARTNER,
    profiles: dto.partner ? { [SERVER_PARTNER]: profileOf(dto.partner, dto.why ?? '') } : {},
    status: statusOf(dto),
    ...(dto.status === 'ended' ? { chatEnded: true as const } : {}),
    ...(dto.partnerSharing ? { otherAgreedToShare: true } : {}),
    sentAt: dto.sentAt,
    expiresAt: dto.expiresAt,
  };
}

export function ownStoriesFromServer(dto: LetterDto): OwnLetterStory[] {
  return dto.myStories.map(s => ({ id: s.id, text: s.text, state: s.state, ...(s.previous ? { previous: s.previous } : {}) }));
}

/** 앱의 것이라 서버 편지로 바꿔도 남기는 표시 — 열어 봄, 이 기기에서 한 차단(차단한 편지는 다시 받아도 열리지 않는다) */
function keptMarks(before: Letter | undefined): Pick<Letter, 'openedByMe' | 'blockedByMe'> {
  return { ...(before?.openedByMe ? { openedByMe: true } : {}), ...(before?.blockedByMe ? { blockedByMe: true } : {}) };
}

/** 서버가 준 편지로 바꾼다. 서버에 없는 편지는 남기지 않는다(편지함 금지). 앱의 표시는 남긴다 */
export function mergeServerLetters(state: Pick<AppState, 'letters' | 'ownLetterStories'>, dtos: LetterDto[]): Pick<AppState, 'letters' | 'ownLetterStories'> {
  return {
    letters: dtos.map(dto => ({ ...letterFromServer(dto), ...keptMarks(state.letters.find(l => l.id === dto.id)) })),
    ownLetterStories: Object.fromEntries(dtos.map(dto => [dto.id, ownStoriesFromServer(dto)])),
  };
}

/** 편지 하나만 바꾼다 — 답한 뒤 서버가 돌려준 편지 */
export function mergeServerLetter(state: Pick<AppState, 'letters' | 'ownLetterStories'>, dto: LetterDto): Pick<AppState, 'letters' | 'ownLetterStories'> {
  const exists = state.letters.some(l => l.id === dto.id);
  const next = { ...letterFromServer(dto), ...keptMarks(state.letters.find(l => l.id === dto.id)) };
  return {
    letters: exists ? state.letters.map(l => (l.id === dto.id ? next : l)) : [next, ...state.letters],
    ownLetterStories: { ...state.ownLetterStories, [dto.id]: ownStoriesFromServer(dto) },
  };
}

/** 서버는 상대 사진을 API 경로(letter-photos/<표>)로 준다 — 앱의 API 주소를 붙인다. 온전한 주소는 그대로 */
export function withPhotoBase(dto: LetterDto, base: string): LetterDto {
  if (!dto.partner) return dto;
  const absolute = (url: string) => (/^[a-z]+:/i.test(url) ? url : `${base.replace(/\/$/, '')}/${url}`);
  return { ...dto, partner: { ...dto.partner, photoUrls: dto.partner.photoUrls.map(absolute) } };
}
