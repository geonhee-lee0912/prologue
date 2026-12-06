import { Ionicons } from '@expo/vector-icons';
import { Redirect, useRouter } from 'expo-router';
import { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { Text } from '../../components/AppText';
import { ChatAnnouncement } from '../../components/ChatAnnouncement';
import { Button, Header, Screen, type IconName } from '../../components/ui';
import { announcementDraft, moveAnnouncement, roomAnnouncements } from '../../domain/chat-announcements';
import { useAppStore } from '../../state/app-store';
import { useChatTheme } from '../../state/chat-theme';
import { COLORS, RADIUS, SPACE, TYPE } from '../../theme/tokens';

function EditAction({ label, icon, disabled, onPress }: { label: string; icon: IconName; disabled?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled} onPress={onPress}
    style={styles.editAction}><Ionicons name={icon} size={18} color={disabled ? COLORS.line : COLORS.sub} /></Pressable>;
}

function LocalEditor() {
  const router = useRouter();
  const theme = useChatTheme(s => s.theme);
  const access = useAppStore(s => s.galpiChatAccess);
  const endsAt = useAppStore(s => s.trialEndsAt);
  const [draft, setDraft] = useState(() => [...useAppStore.getState().galpiAnnouncements]);
  const [focus, setFocus] = useState<string | undefined>(draft[0]?.id);
  const nextId = useRef(0);
  const fields = useRef(new Map<string, TextInput>());
  const clean = announcementDraft(draft);
  const preview = roomAnnouncements(draft.filter(n => n.message.trim().length > 0), access, endsAt);
  const back = () => router.canGoBack() ? router.back() : router.replace('/settings');

  function add() {
    const id = `local-notice-${Date.now()}-${++nextId.current}`;
    setDraft(current => [...current, { id, message: '' }]);
    setFocus(id);
    requestAnimationFrame(() => fields.current.get(id)?.focus());
  }
  function save() {
    if (!clean) return;
    useAppStore.setState({ galpiAnnouncements: clean });
    router.replace('/galpi/chat');
  }

  return <Screen edges={['top', 'bottom']}>
    <Header title="대화방 공지 편집" onBack={back} />
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.heading}>대화방 미리보기</Text>
        <View style={[styles.preview, { backgroundColor: theme.colors.background }]}>
          <View style={styles.previewHeader}><Ionicons name="arrow-back" size={17} color={theme.colors.incomingText} />
            <Text style={[TYPE.label, { color: theme.colors.incomingText }]}>갈피</Text></View>
          {preview.length ? <ChatAnnouncement notices={preview} colors={theme.notice} preview previewFocusId={focus} />
            : <Text style={styles.hint}>표시할 공지가 없어요.</Text>}
        </View>
        <View style={styles.headingRow}>
          <Text accessibilityRole="header" style={styles.heading}>운영 공지 {draft.length}개</Text>
          <Pressable accessibilityRole="button" accessibilityLabel="공지 추가" onPress={add} style={styles.add}>
            <Ionicons name="add" size={18} color={COLORS.mark} /><Text style={styles.addLabel}>공지 추가</Text>
          </Pressable>
        </View>
        <Text style={styles.hint}>이번 미리보기에서만 적용돼요. 무료 체험 안내는 이용 상태에 맞춰 첫 장에 표시돼요.</Text>
        {draft.map((item, index) => <View key={item.id} style={styles.item}>
          <View style={styles.row}>
            <Text style={styles.number}>공지 {index + 1}</Text>
            <EditAction label={`공지 ${index + 1} 위로`} icon="arrow-up-outline" disabled={!index}
              onPress={() => { setDraft(current => moveAnnouncement(current, item.id, -1)); setFocus(item.id); }} />
            <EditAction label={`공지 ${index + 1} 아래로`} icon="arrow-down-outline" disabled={index === draft.length - 1}
              onPress={() => { setDraft(current => moveAnnouncement(current, item.id, 1)); setFocus(item.id); }} />
            <EditAction label={`공지 ${index + 1} 삭제`} icon="trash-outline"
              onPress={() => { setDraft(current => current.filter(n => n.id !== item.id)); if (focus === item.id) setFocus(undefined); }} />
          </View>
          <TextInput ref={field => { if (field) fields.current.set(item.id, field); else fields.current.delete(item.id); }}
            accessibilityLabel={`공지 ${index + 1} 내용`} multiline textAlignVertical="top" placeholder="대화방에 전할 내용을 입력하세요"
            placeholderTextColor={COLORS.sub} value={item.message} onFocus={() => setFocus(item.id)}
            onChangeText={message => setDraft(current => current.map(n => n.id === item.id ? { ...n, message } : n))} style={styles.input} />
        </View>)}
      </ScrollView>
      <View style={styles.footer}><Button label="적용하고 대화방 보기" disabled={clean === null} onPress={save} /></View>
    </KeyboardAvoidingView>
  </Screen>;
}

export default function AnnouncementEditorScreen() {
  return __DEV__ ? <LocalEditor /> : <Redirect href="/friends" />;
}

const styles = StyleSheet.create({
  flex: { flex: 1 }, content: { paddingHorizontal: SPACE.l, paddingTop: SPACE.l, paddingBottom: SPACE.xl },
  heading: { ...TYPE.heading, color: COLORS.ink },
  preview: { padding: SPACE.m, gap: SPACE.l, marginTop: SPACE.m, paddingBottom: SPACE.xl, borderRadius: RADIUS.card },
  previewHeader: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  headingRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: SPACE.xl },
  add: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 2 }, addLabel: { ...TYPE.action, color: COLORS.mark },
  hint: { ...TYPE.supporting, color: COLORS.sub },
  item: { marginTop: SPACE.m, paddingTop: SPACE.xs, borderTopWidth: StyleSheet.hairlineWidth, borderColor: COLORS.line },
  row: { flexDirection: 'row', alignItems: 'center' }, number: { ...TYPE.label, color: COLORS.ink, flex: 1 },
  editAction: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  input: { minHeight: 80, backgroundColor: COLORS.fill, ...TYPE.body, color: COLORS.ink, fontFamily: 'Pretendard', borderRadius: 12, padding: SPACE.m },
  footer: { flexDirection: 'row', paddingHorizontal: SPACE.l, paddingVertical: SPACE.s },
});
