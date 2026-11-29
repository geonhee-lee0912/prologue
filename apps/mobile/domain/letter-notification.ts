import type { AppState } from './types';

type Mailbox = Pick<AppState, 'letters' | 'galpiMessages'>;
type Response = {
  actionIdentifier: string;
  notification: { request: { identifier: string; content: { data: unknown } } };
};

/** 푸시 데이터에는 편지 참조만 넣는다. 이동할 화면·메시지·공개 범위는 내 앱의 수신 기록으로 결정한다. */
export function letterNotificationTarget(mailbox: Mailbox, account: string | null, data: unknown) {
  if (!account || !data || typeof data !== 'object' || !('kind' in data) || data.kind !== 'intro-letter'
    || !('letterId' in data) || typeof data.letterId !== 'string' || !data.letterId.trim()) return null;
  if (!mailbox.letters.some(letter => letter.id === data.letterId)) return null;
  const original = mailbox.galpiMessages.find(message => message.kind === 'letter'
    && message.receivedFor === account && message.letterId === data.letterId);
  return original ? { pathname: '/galpi/chat' as const, params: { message: original.id } } : null;
}

/** 구독을 먼저 붙이고 마지막 탭도 같은 경로로 처리한다. 다른 종류의 알림은 건드리지 않는다. */
export function listenForLetterTaps(source: {
  defaultAction: string;
  listen: (fn: (response: Response) => void) => { remove(): void };
  last: () => Response | null;
  clear: () => void;
}, receive: (data: unknown) => void) {
  const handled = new Set<string>();
  function onResponse(response: Response) {
    const { identifier, content } = response.notification.request;
    const data = content.data;
    if (response.actionIdentifier !== source.defaultAction || !identifier || !data || typeof data !== 'object'
      || !('kind' in data) || data.kind !== 'intro-letter' || handled.has(identifier)) return;
    handled.add(identifier);
    receive(data);
    const latest = source.last();
    if (latest?.actionIdentifier === response.actionIdentifier && latest.notification.request.identifier === identifier) source.clear();
  }
  const subscription = source.listen(onResponse);
  const previous = source.last();
  if (previous) onResponse(previous);
  return () => subscription.remove();
}
