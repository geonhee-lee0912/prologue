export type NoticePreference = { collapsed: boolean; seenIds: string[] };

export function noticePresentation(ids: string[], preference: NoticePreference | null) {
  const firstNew = ids.findIndex(id => !preference?.seenIds.includes(id));
  return {
    collapsed: preference?.collapsed === true && firstNew === -1,
    initialPage: Math.max(0, firstNew),
  };
}
