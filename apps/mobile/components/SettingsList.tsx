import { Ionicons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, View } from 'react-native';
import { COLORS, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';
import { Header, Screen, type IconName } from './ui';

export function SettingsPage({ title, back, children }: { title: string; back: () => void; children: ReactNode }) {
  return <Screen edges={['top', 'bottom']}>
    <Header title={title} onBack={back} />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>{children}</ScrollView>
  </Screen>;
}

export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.group}>
    <Text accessibilityRole="header" style={styles.groupTitle}>{title}</Text>
    {children}
  </View>;
}

export function SettingsRow({ icon, label, detail, onPress }: {
  icon?: IconName; label: string; detail?: string; onPress: () => void;
}) {
  return <Pressable accessibilityRole="button" accessibilityLabel={detail ? label + ', ' + detail : label} onPress={onPress}
    style={({ pressed }) => [styles.row, pressed && styles.pressed]}>
    {icon && <Ionicons accessible={false} name={icon} size={20} color={COLORS.sub} />}
    <Text style={[styles.label, { flex: 1 }]}>{label}</Text>
    {detail && <Text style={styles.detail}>{detail}</Text>}
    <Ionicons accessible={false} name="chevron-forward" size={15} color={COLORS.sub} />
  </Pressable>;
}

export function PreferenceRow({ title, hint, value, disabled, onChange }: {
  title: string; hint: string; value: boolean; disabled?: boolean; onChange: (value: boolean) => void;
}) {
  return <View style={styles.row}>
    <View style={styles.copy}>
      <Text style={styles.label}>{title}</Text>
      <Text style={styles.hint}>{hint}</Text>
    </View>
    <Switch accessibilityLabel={title} value={value} disabled={disabled} onValueChange={onChange}
      trackColor={{ true: COLORS.mark, false: COLORS.line }} />
  </View>;
}

const styles = StyleSheet.create({
  content: { alignSelf: 'center', width: '100%', maxWidth: 560, paddingBottom: 32 },
  group: { paddingHorizontal: SPACE.l, paddingTop: SPACE.xl, paddingBottom: SPACE.m,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.line },
  groupTitle: { ...TYPE.action, color: COLORS.sub, marginBottom: SPACE.s },
  row: { minHeight: 50, flexDirection: 'row', gap: SPACE.m, alignItems: 'center', paddingVertical: SPACE.m },
  pressed: { backgroundColor: COLORS.fill },
  label: { ...TYPE.body, color: COLORS.ink, flexShrink: 1 },
  detail: { ...TYPE.supporting, color: COLORS.sub, flexShrink: 1, textAlign: 'right' },
  copy: { flex: 1, gap: SPACE.xs },
  hint: { ...TYPE.supporting, color: COLORS.sub },
});
