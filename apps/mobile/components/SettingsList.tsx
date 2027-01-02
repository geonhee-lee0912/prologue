import { Ionicons } from '@expo/vector-icons';
import { Children, Fragment, isValidElement, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { COLORS, SPACE } from '../theme/tokens';
import { Text } from './AppText';
import { ListHeader, ListRow, SectionBand, Switch } from './ds';
import { Header, Screen, type IconName } from './ui';

/** 설정 화면 — 묶음 사이에 회색 띠(디자인 시스템 구역 나눔) */
export function SettingsPage({ title, back, children, footer }: { title: string; back: () => void; children: ReactNode; footer?: ReactNode }) {
  const items = Children.toArray(children);
  return <Screen edges={footer ? ['top'] : ['top', 'bottom']}>
    <Header title={title} onBack={back} />
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      {items.map((child, i) => {
        const between = i > 0 && isValidElement(child) && child.type === SettingsGroup;
        return <Fragment key={isValidElement(child) ? child.key ?? i : i}>{between && <SectionBand />}{child}</Fragment>;
      })}
    </ScrollView>
    {footer && <View style={styles.footer}>{footer}</View>}
  </Screen>;
}

/** 설정 묶음 — 구역 머리 + 줄. 줄은 화면 끝까지 눌리고 좌우 24 */
export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return <View style={styles.group}>
    <ListHeader title={title} />
    {children}
  </View>;
}

export function SettingsRow({ icon, label, detail, onPress, tone }: {
  icon?: IconName; label: string; detail?: string; onPress: () => void; tone?: 'danger';
}) {
  return <ListRow onPress={onPress} detail={detail} arrow
    left={icon && <Ionicons accessible={false} name={icon} size={22} color={COLORS.sub} />}
    title={tone === 'danger' ? <TextTone label={label} /> : label} accessibilityLabel={detail ? `${label}, ${detail}` : label} />;
}

function TextTone({ label }: { label: string }) {
  return <Text style={styles.danger}>{label}</Text>;
}

export function PreferenceRow({ title, hint, value, disabled, onChange }: {
  title: string; hint: string; value: boolean; disabled?: boolean; onChange: (value: boolean) => void;
}) {
  return <ListRow title={title} description={hint}
    right={<Switch accessibilityLabel={title} value={value} disabled={disabled} onValueChange={onChange} />} />;
}

const styles = StyleSheet.create({
  content: { alignSelf: 'center', width: '100%', maxWidth: 560, paddingBottom: SPACE.xxl },
  group: { paddingBottom: SPACE.s },
  footer: { alignSelf: 'center', width: '100%', maxWidth: 560 },
  danger: { color: COLORS.danger },
});
