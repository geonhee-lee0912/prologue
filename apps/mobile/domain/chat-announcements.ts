export interface RoomAnnouncement { id: string; message: string }

const trialDate = new Intl.DateTimeFormat('ko-KR', {
  month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
});

export function roomAnnouncements(notices: RoomAnnouncement[], access: 'trial' | 'expired' | 'member', endsAt: number | null, beforeLaunch = false,
  replied = true): RoomAnnouncement[] {
  // 소개가 열리기 전에는 모두 무료라 체험 안내를 띄우지 않는다 (컨셉 v2 8장)
  if (access === 'member' || beforeLaunch) return notices;
  // 첫 인사에 답하기 전에는 체험 시작 안내를 띄우지 않는다 — 첫 만남이 판매 안내로 시작하지 않게
  if (endsAt === null && access === 'trial' && !replied) return notices;
  const system = access === 'expired'
    ? { id: 'trial-ended', message: '무료 체험이 끝났어요. 소개 편지는 계속 받을 수 있어요.' }
    : endsAt === null ? { id: 'trial-before', message: '7일 무료 체험은 원할 때 시작할 수 있어요. 상점의 구독 안내에서 시작해요.' }
    : { id: 'trial-active', message: `무료 체험 · ${trialDate.format(endsAt)}까지` };
  return [system, ...notices];
}

export function moveAnnouncement(draft: RoomAnnouncement[], id: string, step: -1 | 1): RoomAnnouncement[] {
  const from = draft.findIndex(notice => notice.id === id);
  const to = from + step;
  if (from < 0 || to < 0 || to >= draft.length) return draft;
  const moved = [...draft];
  [moved[from], moved[to]] = [moved[to], moved[from]];
  return moved;
}

export function announcementDraft(draft: RoomAnnouncement[]): RoomAnnouncement[] | null {
  if (draft.some(notice => !notice.message.trim())) return null;
  return draft.map(notice => ({ ...notice, message: notice.message.trim() }));
}
