/**
 * 사람 대화를 어디까지 읽었는지 — 이 기기의 것이다(서버는 모른다, 하드룰 6).
 * 서버 계정은 앱을 다시 켜면 대화방을 서버에서 새로 받으므로, 읽은 위치를 계정별로 기기에 남겨 되살린다
 */
type Read = { id: string; lastReadAt: string | null };

export function roomReadPositions(rooms: Read[]): Record<string, string> {
  return Object.fromEntries(rooms.filter(r => r.lastReadAt !== null).map(r => [r.id, r.lastReadAt as string]));
}

/**
 * 남긴 위치를 되살린다 — 이 기기에서 더 뒤까지 읽었으면 그대로.
 * 읽은 위치가 남은 대화방은 이 기기에서 열어 본 것이라 축하(갈피의 "두 분 다 이야기 나눠 보고 싶대요")도 끝난 것으로 둔다
 */
export function withRestoredRoomReads<T extends Read & { celebrated?: boolean }>(rooms: T[], stored: Record<string, string>): T[] {
  return rooms.map(r => {
    const at = stored[r.id];
    if (!at) return r;
    return { ...r, ...(r.lastReadAt === null || at > r.lastReadAt ? { lastReadAt: at } : {}), ...('celebrated' in r ? { celebrated: true } : {}) };
  });
}
