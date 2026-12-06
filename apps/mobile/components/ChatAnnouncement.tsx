import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import type { RoomAnnouncement } from '../domain/chat-announcements';
import { noticePresentation } from '../domain/announcement-display';
import { readNoticePreference, saveNoticePreference } from '../state/announcement-preference';
import { SPACE, TYPE } from '../theme/tokens';
import type { NoticeColors } from '../theme/chat-colors';
import { Text } from './AppText';
import { chatSurfaces } from './ChatRoomLayout';

type NoticeProps = { notices: RoomAnnouncement[]; colors: NoticeColors; preview?: boolean; previewFocusId?: string };
export function ChatAnnouncement({ notices, colors, preview, previewFocusId }: NoticeProps) {
  if (!notices.length) return null;
  return <NoticeCard key={JSON.stringify([previewFocusId, ...notices.map(n => n.id)])} notices={notices} colors={colors}
    preview={preview} previewFocusId={previewFocusId} />;
}

function NoticeIcon({ color }: { color: string }) {
  return <Ionicons name="megaphone-outline" size={18} color={color} aria-hidden />;
}

function NoticeCard({ notices, colors, preview, previewFocusId }: NoticeProps) {
  const surface = { backgroundColor: colors.background };
  // 목록이 바뀌면 새 공지에서 시작한다. 본문만 바뀌거나 방 안에서 스크롤할 때는 위치를 유지한다.
  const [visit] = useState(() => {
    const ids = notices.map(n => n.id);
    const previous = preview ? null : readNoticePreference();
    const display = noticePresentation(ids, previous);
    return { ids, previous, ...display, initialPage: preview && previewFocusId ? Math.max(0, ids.indexOf(previewFocusId)) : display.initialPage };
  });
  const [collapsed, setCollapsed] = useState(visit.collapsed);
  useEffect(() => {
    if (!preview && visit.ids.some(id => !visit.previous?.seenIds.includes(id))) {
      saveNoticePreference({ collapsed: visit.previous?.collapsed ?? true, seenIds: visit.ids });
    }
  }, [visit, preview]);

  function toggle() {
    if (!preview) saveNoticePreference({ collapsed: !collapsed, seenIds: visit.ids });
    setCollapsed(!collapsed);
  }

  // 접힌 줄: 가리키는 공지의 첫 줄만 — 대화를 덜 가린다 (운영자 화면 검토 2026-12-06)
  if (collapsed) {
    const lead = notices[Math.min(visit.initialPage, notices.length - 1)];
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={`공지 ${notices.length}개 펼치기. ${lead.message}`}
        aria-expanded={false} onPress={toggle} hitSlop={4}
        style={[chatSurfaces.notice, styles.summary, surface]}>
        <NoticeIcon color={colors.icon} />
        <Text numberOfLines={1} style={[TYPE.notice, styles.summaryText, { color: colors.text }]}>{lead.message}</Text>
        {notices.length > 1 && <Text style={[TYPE.notice, { color: colors.text }]}>{notices.length}개</Text>}
        <Ionicons name="chevron-down" size={14} color={colors.text} />
      </Pressable>
    );
  }
  return (
    <View style={[chatSurfaces.notice, styles.bar, notices.length > 1 && styles.pagedBar, surface]}>
      {notices.length === 1
        ? <NoticeBody key={notices[0].id} message={notices[0].message} colors={colors} />
        : <NoticePager notices={notices} initialPage={visit.initialPage} colors={colors} />}
      <Pressable accessibilityRole="button" accessibilityLabel="공지 한 줄로 접기"
        aria-expanded={true} onPress={toggle} style={styles.fold}>
        <Ionicons name="chevron-up" size={16} color={colors.text} />
      </Pressable>
    </View>
  );
}

function NoticeBody({ message, active = true, colors }: { message: string; active?: boolean; colors: NoticeColors }) {
  const [fullHeight, setFullHeight] = useState(0);
  const [foldedHeight, setFoldedHeight] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const pressStartX = useRef<number | null>(null);
  const canExpand = foldedHeight > 0 && fullHeight > foldedHeight + 1;
  const showFull = canExpand && expanded;
  const textStyle = [TYPE.notice, { color: colors.text }];

  return <Pressable disabled={!canExpand} accessible focusable={active && canExpand} tabIndex={active && canExpand ? 0 : -1}
    accessibilityRole={canExpand ? 'button' : 'text'}
    accessibilityLabel={`공지. ${message}`} aria-expanded={canExpand ? showFull : undefined}
    accessibilityHint={canExpand ? (showFull ? '누르면 두 줄로 접어요.' : '누르면 전체 내용을 펼쳐요.') : undefined}
    onPressIn={event => { pressStartX.current = event.nativeEvent.pageX; }}
    onPress={event => {
      const start = pressStartX.current;
      pressStartX.current = null;
      if (Platform.OS === 'web' && start != null && Math.abs(event.nativeEvent.pageX - start) > 28) return;
      setExpanded(!showFull);
    }} style={styles.noticeRow}>
    <View style={styles.icon}><NoticeIcon color={colors.icon} /></View>
    <View style={styles.textColumn}>
      {/* 같은 폭에서 두 줄 본문과 전문을 실측해 기기 폭과 글자 확대를 반영한다. */}
      <Text selectable={false} numberOfLines={2} ellipsizeMode="tail" aria-hidden={showFull}
        style={[textStyle, showFull && styles.measureText]}
        onLayout={event => setFoldedHeight(event.nativeEvent.layout.height)}>{message}</Text>
      <Text selectable={false} aria-hidden={!showFull} style={[textStyle, !showFull && styles.measureText]}
        onLayout={event => setFullHeight(event.nativeEvent.layout.height)}>{message}</Text>
    </View>
  </Pressable>;
}

function NoticePager({ notices, initialPage, colors }: NoticeProps & { initialPage: number }) {
  const pager = useRef<ScrollView>(null);
  const current = useRef(initialPage);
  const mouseStart = useRef<{ x: number; y: number } | null>(null);
  const [page, setPage] = useState(initialPage);
  const [width, setWidth] = useState(0);
  const [heights, setHeights] = useState<Record<number, number>>({});

  useEffect(() => {
    if (width > 0) pager.current?.scrollTo({ x: width * current.current, animated: false });
  }, [width]);

  const last = notices.length - 1;
  const goTo = (index: number) => pager.current?.scrollTo({ x: index * width, animated: true });
  return (
    <View style={styles.viewport} onLayout={event => setWidth(event.nativeEvent.layout.width)}>
      {width > 0 && <ScrollView ref={pager} horizontal pagingEnabled directionalLockEnabled
        style={{ height: heights[page], flexGrow: 0 }} contentContainerStyle={styles.pages}
        showsHorizontalScrollIndicator={false} scrollEventThrottle={16}
        onScroll={event => {
          const index = Math.max(0, Math.min(last, Math.round(event.nativeEvent.contentOffset.x / width)));
          current.current = index;
          setPage(index);
        }}
        onPointerDown={event => {
          if (Platform.OS === 'web' && event.nativeEvent.pointerType === 'mouse')
            mouseStart.current = { x: event.nativeEvent.clientX, y: event.nativeEvent.clientY };
        }}
        onPointerCancel={() => { mouseStart.current = null; }}
        onPointerUp={event => {
          const start = mouseStart.current;
          mouseStart.current = null;
          if (!start) return;
          const dx = event.nativeEvent.clientX - start.x;
          const dy = event.nativeEvent.clientY - start.y;
          if (Math.abs(dx) > 28 && Math.abs(dx) > Math.abs(dy))
            goTo(Math.max(0, Math.min(last, current.current - Math.sign(dx))));
        }}>
        {notices.map((notice, index) => <View key={notice.id} style={{ width }}
          onLayout={event => {
            const height = Math.ceil(event.nativeEvent.layout.height);
            setHeights(previous => previous[index] === height ? previous : { ...previous, [index]: height });
          }}
          aria-hidden={index !== page} importantForAccessibility={index === page ? 'auto' : 'no-hide-descendants'}>
          <NoticeBody message={notice.message} active={index === page} colors={colors} />
        </View>)}
      </ScrollView>}
      <View style={styles.indicators}>
        {notices.map((notice, index) => (
          <Pressable key={notice.id} accessibilityRole="button"
            accessibilityLabel={`공지 ${notices.length}개 중 ${index + 1}번째 보기`}
            accessibilityState={{ selected: index === page }}
            onPress={() => goTo(index)} style={styles.indicatorButton}>
            <View style={[styles.indicator, { backgroundColor: index === page ? colors.active : colors.inactive }]} />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { minHeight: 44, paddingHorizontal: SPACE.l, paddingVertical: SPACE.m },
  pagedBar: { paddingBottom: 0 },
  noticeRow: { flexDirection: 'row', alignItems: 'flex-start', gap: SPACE.s, paddingRight: 28 },
  fold: { position: 'absolute', right: 0, top: 0, width: 44, height: 38, alignItems: 'center', justifyContent: 'center' },
  summary: { minHeight: 40, paddingHorizontal: SPACE.l, flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  summaryText: { flex: 1, minWidth: 0 },
  icon: { minHeight: TYPE.notice.lineHeight, justifyContent: 'center' },
  textColumn: { flex: 1, minWidth: 0 },
  measureText: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0, pointerEvents: 'none' },
  viewport: { minWidth: 0, overflow: 'hidden' },
  pages: { alignItems: 'flex-start' },
  indicators: { flexDirection: 'row', justifyContent: 'center' },
  indicatorButton: { width: 24, height: 24, flexShrink: 1, justifyContent: 'center', paddingHorizontal: 2 },
  indicator: { height: 3, borderRadius: 2 },
});
