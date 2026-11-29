import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { RADIUS, SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';

const chatDate = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'long' });

export function useChatBubbleWidth() {
  const { width } = useWindowDimensions();
  // 양쪽 여백, 아바타, 전송 시각 자리를 제외한 폭을 두 대화방이 공유한다.
  return Math.min(280, Math.max(width / 2, width - 2 * CHAT_INSET - 36 - SPACE.s - SPACE.xs - 56));
}

export function ChatDateChip({ at, previousAt }: { at: string; previousAt?: string }) {
  const t = useTheme();
  const date = new Date(at);
  if (previousAt && new Date(previousAt).toDateString() === date.toDateString()) return null;
  return <View style={[styles.dateChip, { backgroundColor: t.line }]}>
    <Text style={[TYPE.caption, { color: t.ink }]}>{chatDate.format(date)}</Text>
  </View>;
}

type Props = {
  background: string;
  wallpaper?: ReactNode;
  header: ReactNode;
  notices?: ReactNode;
  bottom: ReactNode;
  menu?: ReactNode;
  scrollRef: RefObject<ScrollView | null>;
  messageCount: number;
  /** 홈에서 확인할 메시지를 눌렀을 때의 콘텐츠 좌표. null이면 해당 행의 배치를 기다린다. */
  entryMessageY?: number | null;
  onVisibleWindow?: (top: number, bottom: number) => void;
  children: ReactNode;
};

export function ChatRoomLayout({ background, wallpaper, header, notices, bottom, menu, scrollRef, messageCount, entryMessageY, onVisibleWindow, children }: Props) {
  const [noticeHeight, setNoticeHeight] = useState(0);
  const [bottomHeight, setBottomHeight] = useState(0);
  const previousCount = useRef(messageCount);
  const atBottom = useRef(true);
  const lastOffset = useRef(0);
  const [viewportHeight, setViewportHeight] = useState(0);
  const [contentHeight, setContentHeight] = useState(0);
  const paddingBottom = bottomHeight + SPACE.xl;
  const paddingTop = noticeHeight + SPACE.l;
  const placedEntry = useRef(false);
  useEffect(() => {
    if (typeof entryMessageY !== 'number' || placedEntry.current || !bottomHeight || !viewportHeight || !contentHeight) return;
    const y = Math.max(0, Math.min(entryMessageY - paddingTop, contentHeight - viewportHeight));
    scrollRef.current?.scrollTo({ y, animated: false });
    lastOffset.current = y;
    placedEntry.current = true;
    atBottom.current = contentHeight - viewportHeight - y <= SPACE.xl;
  }, [entryMessageY, bottomHeight, viewportHeight, contentHeight, paddingTop, scrollRef]);

  useEffect(() => {
    if (!onVisibleWindow || !viewportHeight || !bottomHeight || (entryMessageY !== undefined && !placedEntry.current)) return;
    onVisibleWindow(lastOffset.current + noticeHeight, lastOffset.current + viewportHeight - bottomHeight - SPACE.s);
  }, [entryMessageY, onVisibleWindow, viewportHeight, noticeHeight, bottomHeight, contentHeight]);

  return (
    <KeyboardAvoidingView style={[styles.screen, { backgroundColor: background }]} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <SafeAreaView style={styles.screen}>
        <View style={[styles.header, { backgroundColor: background }]}>{header}</View>
        <View style={styles.screen}>
          {wallpaper}
          <ScrollView ref={scrollRef} style={styles.messageScroll} keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ paddingHorizontal: CHAT_INSET, paddingTop, paddingBottom }}
            scrollIndicatorInsets={{ top: noticeHeight, bottom: bottomHeight + SPACE.s }}
            onLayout={event => {
              setViewportHeight(event.nativeEvent.layout.height);
              if (entryMessageY === undefined && atBottom.current) scrollRef.current?.scrollToEnd({ animated: false });
            }}
            scrollEventThrottle={16}
            onScroll={({ nativeEvent: e }) => {
              const offset = Math.max(0, e.contentOffset.y);
              if (e.contentSize.height - e.layoutMeasurement.height - offset <= SPACE.xl) atBottom.current = true;
              else if (offset < lastOffset.current) atBottom.current = false;
              lastOffset.current = offset;
              if (bottomHeight && (entryMessageY === undefined || placedEntry.current)) {
                onVisibleWindow?.(offset + noticeHeight, offset + e.layoutMeasurement.height - bottomHeight - SPACE.s);
              }
            }}
            onContentSizeChange={(_width, height) => {
              setContentHeight(height);
              const appended = messageCount > previousCount.current;
              previousCount.current = messageCount;
              if (entryMessageY === undefined ? atBottom.current || (appended && !onVisibleWindow) : placedEntry.current && atBottom.current) {
                scrollRef.current?.scrollToEnd({ animated: false });
              }
            }}>
            {children}
          </ScrollView>
          <View pointerEvents="box-none" style={styles.notices} onLayout={e => setNoticeHeight(e.nativeEvent.layout.height)}>
            {notices}
          </View>
          <View pointerEvents="box-none" style={styles.bottom} onLayout={e => setBottomHeight(e.nativeEvent.layout.height)}>
            {bottom}
          </View>
          {menu && <View pointerEvents="box-none" style={styles.menu}>{menu}</View>}
        </View>
      </SafeAreaView>
    </KeyboardAvoidingView>
  );
}

const CHAT_INSET = SPACE.m;
const styles = StyleSheet.create({
  dateChip: { alignSelf: 'center', borderRadius: 20, paddingHorizontal: SPACE.m, paddingVertical: SPACE.xs,
    marginTop: SPACE.l, marginBottom: SPACE.xs },
  screen: { flex: 1 },
  messageScroll: { flex: 1, ...(Platform.OS === 'web' && { scrollbarGutter: 'stable both-edges' }) },
  notices: { position: 'absolute', top: 0, left: CHAT_INSET, right: CHAT_INSET, rowGap: SPACE.xs, zIndex: 1 },
  header: {
    flexDirection: 'row', alignItems: 'center', gap: SPACE.s, minHeight: 52, paddingHorizontal: CHAT_INSET, zIndex: 3,
  },
  bottom: { position: 'absolute', bottom: SPACE.s, left: CHAT_INSET, right: CHAT_INSET, zIndex: 2 },
  menu: { ...StyleSheet.absoluteFillObject, zIndex: 4 },
});

export const chatSurfaces = StyleSheet.create({
  messageContinuation: { marginTop: 6 },
  messageGroupStart: { marginTop: SPACE.m },
  bubble: { borderRadius: RADIUS.bubble },
  incomingStart: { borderTopLeftRadius: 4 },
  outgoingStart: { borderTopRightRadius: 4 },
  composerInput: { ...TYPE.body, flex: 1, maxHeight: 120, ...Platform.select({ web: { outlineStyle: 'solid', outlineWidth: 0 } }) },
  notice: {
    marginTop: SPACE.xs, marginBottom: SPACE.xs, borderRadius: RADIUS.card,
    ...Platform.select({
      ios: { shadowColor: '#191919', shadowOpacity: 0.05, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } },
      android: { elevation: 1 }, web: { boxShadow: '0 1px 5px rgba(25,25,25,0.05)' },
    }),
  },
  composer: {
    borderRadius: 22, borderWidth: StyleSheet.hairlineWidth,
    ...Platform.select({
      ios: { shadowColor: '#191919', shadowOpacity: 0.055, shadowRadius: 5, shadowOffset: { width: 0, height: 2 } },
      android: { elevation: 2 }, web: { boxShadow: '0 2px 7px rgba(25,25,25,0.055)' },
    }),
  },
});

export function chatBubbleShape(mine: boolean, startsGroup: boolean) {
  return [chatSurfaces.bubble, startsGroup && (mine ? chatSurfaces.outgoingStart : chatSurfaces.incomingStart)];
}
