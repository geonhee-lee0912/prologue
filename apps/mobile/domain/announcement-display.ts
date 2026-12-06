export type NoticePreference = { collapsed: boolean; seenIds: string[] };

export function noticePresentation(ids: string[], preference: NoticePreference | null) {
  const firstNew = ids.findIndex(id => !preference?.seenIds.includes(id));
  return {
    // 기본은 한 줄로 접는다 — 새 공지는 접힌 줄에 그 문장이 보인다 (운영자 화면 검토 2026-12-06)
    collapsed: preference?.collapsed !== false,
    initialPage: Math.max(0, firstNew),
  };
}
