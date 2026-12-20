import { Ionicons } from '@expo/vector-icons';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { savedCriteria } from '../domain/introduction-criteria';
import type { GalpiMessage } from '../domain/types';
import { confirmCardAreas, hydrateCriteriaIfMissing } from '../lib/meeting-area-server';
import { syncCriteria } from '../lib/profile-server-live';
import { useAppStore } from '../state/app-store';
import { RADIUS, SPACE, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { Text } from './AppText';
import { AreaSelect } from './ProfileFields';

/** 앱 안의 예시 대본이 놓는 지역 확인 카드 */
export function MeetingAreaCheck({ message, style }: { message: Extract<GalpiMessage, { kind: 'meetingAreaCheck' }>; style: StyleProp<ViewStyle> }) {
  const confirm = useAppStore(s => s.confirmMeetingAreas);
  return <AreaCheckCard areas={message.areas} confirmed={message.confirmed} style={style} onSave={async areas => {
    confirm(message.id, areas);
    void syncCriteria(useAppStore.getState().introductionCriteria);
    return true;
  }} />;
}

/** 서버의 갈피가 묻는 지역 확인 — 소개 기준을 저장한 뒤 서버에 답한다 (소개 준비 연결 설계) */
export function ServerMeetingAreaCheck({ message, style }: { message: Extract<GalpiMessage, { kind: 'text' }>; style: StyleProp<ViewStyle> }) {
  // 고른 지역을 글 하나로 골라 낸다 — 배열을 그대로 고르면 기준이 비었을 때 매번 새 배열이라 다시 그리기를 되풀이한다
  const savedText = useAppStore(s => savedCriteria(s).meetingAreas.join('\n'));
  const saved = savedText ? savedText.split('\n') : [];
  const answeredKey = message.quickReply?.answeredKey ?? null;
  // 시작 화면을 거치지 않고 들어왔으면 서버 프로필을 받아 둔다 — 확인한 지역이 0곳으로 보이지 않게
  useEffect(() => { hydrateCriteriaIfMissing(); }, []);
  return <AreaCheckCard areas={saved} confirmed={answeredKey !== null} style={style} onSave={async areas =>
    await confirmCardAreas(message.id, areas) === 'ok'} />;
}

function AreaCheckCard({ areas: shown, confirmed, onSave, style }: {
  areas: string[]; confirmed: boolean; onSave: (areas: string[]) => Promise<boolean>; style: StyleProp<ViewStyle>;
}) {
  const t = useTheme();
  const [draft, setDraft] = useState<string[] | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const editing = draft !== null;
  const areas = draft ?? shown;
  const areaText = shown.join(' · ');

  if (confirmed) {
    return <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
      accessibilityLabel={`만남 선호 지역 ${shown.length}곳${expanded ? ', ' + areaText : ''}`}
      onPress={() => setExpanded(open => !open)} style={[styles.summary, style]}>
      <View style={styles.summaryHeader}>
        <Ionicons name="checkmark-circle" size={16} color={t.ink} />
        <Text style={[TYPE.action, styles.summaryTitle, { color: t.ink }]}>만남 선호 지역</Text>
        <Text style={[TYPE.supporting, { color: t.sub }]}>{shown.length}곳</Text>
        <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={14} color={t.sub} />
      </View>
      {expanded && <View style={[styles.confirmedAreas, { borderTopColor: t.line }]}>
        {shown.map(area => <Text key={area} style={[TYPE.body, { color: t.ink }]}>{area}</Text>)}
      </View>}
    </Pressable>;
  }

  async function save() {
    if (busy) return;
    setBusy(true);
    setFailed(false);
    const ok = await onSave(areas);
    setBusy(false);
    if (ok) setDraft(null);
    else setFailed(true);
  }

  return <View style={[styles.card, style]}>
    <View style={styles.caption}>
      <Ionicons name="location" size={14} color={t.sub} />
      <Text style={[TYPE.caption, { color: t.sub }]}>소개 기준</Text>
    </View>
    <Text style={[TYPE.label, { color: t.ink }]}>편하게 만날 지역</Text>
    {editing ? <View style={styles.editor}>
      {areas.map(area => <Pressable key={area} accessibilityRole="button" accessibilityLabel={area + ' 제외'}
        onPress={() => setDraft(areas.filter(item => item !== area))}
        style={[styles.area, { backgroundColor: t.fill }]}>
        <Text style={[TYPE.supporting, { color: t.ink }]}>{area}</Text>
        <Ionicons name="close" size={14} color={t.sub} />
      </Pressable>)}
      <AreaSelect label="지역 추가" onSelect={area => setDraft(current => [...new Set([...(current ?? []), area])])} />
    </View> : areas.length > 0 && <Text style={[TYPE.supporting, { color: t.sub }]}>{areaText}</Text>}
    <View style={[styles.actions, { borderTopColor: t.line }]}>
      {(editing || areas.length > 0) && <Pressable accessibilityRole="button"
        onPress={() => setDraft(editing ? null : [...shown])} style={styles.secondary}>
        <Text style={[TYPE.action, { color: t.sub }]}>{editing ? '취소' : '수정'}</Text>
      </Pressable>}
      <Pressable accessibilityRole="button" disabled={busy || (editing && !areas.length)}
        onPress={areas.length ? () => void save() : () => setDraft([])}
        style={[styles.primary, { backgroundColor: editing && !areas.length ? t.fill : t.ink }]}>
        <Text style={[TYPE.action, { color: editing && !areas.length ? t.sub : t.onInk }]}>
          {editing ? '확인' : areas.length ? '이대로 확인' : '지역 선택'}
        </Text>
      </Pressable>
    </View>
    {failed && <Text style={[TYPE.caption, { color: t.sub }]} accessibilityLiveRegion="polite">저장하지 못했어요. 잠시 뒤 다시 시도해 주세요.</Text>}
  </View>;
}

const styles = StyleSheet.create({
  card: { flexShrink: 1, minWidth: 0, padding: SPACE.l, gap: SPACE.xs },
  caption: { flexDirection: 'row', alignItems: 'center', gap: SPACE.xs, marginBottom: SPACE.s },
  editor: { gap: SPACE.s, marginTop: SPACE.xs },
  area: { minHeight: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: SPACE.m, borderRadius: RADIUS.chip },
  actions: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, marginTop: SPACE.s, paddingTop: SPACE.s, borderTopWidth: StyleSheet.hairlineWidth },
  secondary: { minWidth: 52, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  primary: { flex: 1, minHeight: 44, borderRadius: RADIUS.chip, alignItems: 'center', justifyContent: 'center' },
  summary: { flexShrink: 1, minWidth: 0, paddingHorizontal: SPACE.m },
  summaryHeader: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  summaryTitle: { flex: 1, minWidth: 0 },
  confirmedAreas: { borderTopWidth: StyleSheet.hairlineWidth, paddingVertical: SPACE.m, gap: SPACE.s },
});
