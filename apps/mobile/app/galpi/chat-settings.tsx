import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { Header, Screen } from '../../components/ui';
import { saveChatTheme, useChatTheme } from '../../state/chat-theme';
import { CHAT_THEMES, type ChatTheme } from '../../theme/chat-colors';
import { COLORS, SPACE, TYPE } from '../../theme/tokens';

export default function ChatSettingsScreen() {
  const router = useRouter();
  const selected = useChatTheme(s => s.theme.id);
  const [saveFailed, setSaveFailed] = useState(false);
  function select(theme: ChatTheme) {
    try {
      saveChatTheme(theme);
      setSaveFailed(false);
    } catch {
      setSaveFailed(true);
    }
  }
  return (
    <Screen edges={['top', 'bottom']}>
      <Header title="대화방 설정" onBack={() => router.canGoBack() ? router.back() : router.replace('/galpi/chat')} />
      <ScrollView contentContainerStyle={styles.content}>
        <Text accessibilityRole="header" style={styles.heading}>대화방 테마</Text>
        <Text style={styles.detail}>이 기기의 모든 대화방에 적용돼요.</Text>
        <View accessibilityRole="radiogroup" accessibilityLabel="대화방 테마">
          {CHAT_THEMES.map(theme => (
            <Pressable key={theme.id} accessibilityRole="radio" accessibilityLabel={theme.label}
              aria-checked={theme.id === selected} accessibilityState={{ checked: theme.id === selected }}
              onPress={() => select(theme)} style={styles.row}>
              <View aria-hidden style={[styles.swatch, { backgroundColor: theme.colors.background }]}>
                <View style={[styles.bubble, { backgroundColor: theme.colors.incoming }]} />
                <View style={[styles.bubble, styles.outgoing, { backgroundColor: theme.colors.outgoing }]} />
              </View>
              <Text style={styles.label}>{theme.label}</Text>
              {selected === theme.id && <Ionicons name="checkmark" size={22} color={COLORS.ink} />}
            </Pressable>
          ))}
        </View>
        {saveFailed && <Text accessibilityRole="alert" style={styles.error}>테마를 저장하지 못했어요. 다시 선택해 주세요.</Text>}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: SPACE.l, paddingTop: SPACE.xl },
  heading: { ...TYPE.heading, color: COLORS.ink },
  detail: { ...TYPE.supporting, color: COLORS.sub, marginTop: SPACE.xs, marginBottom: SPACE.m },
  row: { flexDirection: 'row', gap: SPACE.m, alignItems: 'center', paddingVertical: SPACE.m, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.line },
  swatch: { width: 60, height: 42, borderRadius: 10, justifyContent: 'center', paddingHorizontal: SPACE.s, gap: 3 },
  bubble: { width: 24, height: 10, borderRadius: 5, borderTopLeftRadius: 2 },
  outgoing: { alignSelf: 'flex-end', borderTopLeftRadius: 5, borderTopRightRadius: 2 },
  label: { ...TYPE.label, color: COLORS.ink, flex: 1 },
  error: { ...TYPE.supporting, color: COLORS.danger, marginTop: SPACE.m },
});
