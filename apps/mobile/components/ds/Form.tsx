/** 입력 칸 · 고르기 · 선택지 · 탭 · 체크박스 · 켜고 끄기 · 동의 — docs/agent/design-system.md */
import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode, type Ref } from 'react';
import { Pressable, StyleSheet, View, type TextInput as RNTextInput, type TextInputProps } from 'react-native';
import { choiceKind } from '../../theme/ds';
import { COLORS, RADIUS, SPACE, TYPE } from '../../theme/tokens';
import { Text, TextInput } from '../AppText';

/** 이름표 · 칸 · 도움말 묶음. 이름표 14 굵게(칸과 8), 도움말 13 */
export function FormField({ label, help, error, children, right }: { label?: string; help?: ReactNode; error?: string; children: ReactNode; right?: ReactNode }) {
  return <View style={styles.field}>
    {(!!label || right) && <View style={styles.labelRow}>
      {!!label && <Text style={styles.label}>{label}</Text>}
      {right}
    </View>}
    {children}
    {error ? <Text accessibilityLiveRegion="polite" style={styles.error}>{error}</Text>
      : typeof help === 'string' ? <Text style={styles.help}>{help}</Text> : help}
  </View>;
}

/** 입력 칸 — 옅은 회색 바탕, 높이 52, 둥글기 14. 눌리면 흰 바탕 + 먹색 테두리, 틀리면 빨간 테두리 */
export function TextField({ invalid, multiline, style, onFocus, onBlur, ref, ...rest }: TextInputProps & { invalid?: boolean; ref?: Ref<RNTextInput> }) {
  const [focused, setFocused] = useState(false);
  return <TextInput ref={ref} placeholderTextColor={COLORS.placeholder} multiline={multiline}
    textAlignVertical={multiline ? 'top' : 'center'}
    onFocus={e => { setFocused(true); onFocus?.(e); }}
    onBlur={e => { setFocused(false); onBlur?.(e); }}
    {...rest}
    style={[styles.input, multiline && styles.multiline, focused && styles.focused, invalid && styles.invalid, rest.editable === false && styles.readOnly, style]} />;
}

/** 밑줄형 입력 — 한 화면에 한 가지만 묻는 곳 (글자 22) */
export function LineField({ style, onFocus, onBlur, ...rest }: TextInputProps) {
  const [focused, setFocused] = useState(false);
  return <TextInput placeholderTextColor={COLORS.placeholder}
    onFocus={e => { setFocused(true); onFocus?.(e); }} onBlur={e => { setFocused(false); onBlur?.(e); }}
    {...rest} style={[styles.line, focused && styles.lineFocused, style]} />;
}

/** 고르기 — 입력 칸 모양에 아래 화살표. 누르면 올라오는 창을 연다 */
export function SelectField({ value, placeholder = '선택해 주세요', onPress, label, open }: { value?: string; placeholder?: string; onPress: () => void; label: string; open?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={`${label}, ${value || placeholder}`} accessibilityState={{ expanded: open }}
    onPress={onPress} style={({ pressed }) => [styles.input, styles.select, pressed && styles.selectPressed]}>
    <Text numberOfLines={1} style={[TYPE.body, { color: value ? COLORS.ink : COLORS.placeholder, flex: 1 }]}>{value || placeholder}</Text>
    <Ionicons accessible={false} name={open ? 'chevron-up' : 'chevron-down'} size={20} color={COLORS.placeholder} />
  </Pressable>;
}

/** 2~4개 중 하나 — 회색 알약 막대 안에서 흰 알약이 고른 것을 표시 (TDS Radio) */
export function PillChoice({ options, value, onChange, label }: { options: readonly string[]; value: string; onChange: (v: string) => void; label?: string }) {
  return <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.pill}>
    {options.map(option => {
      const on = option === value;
      return <Pressable key={option} accessibilityRole="radio" accessibilityState={{ checked: on }} onPress={() => onChange(option)}
        style={[styles.pillItem, on && styles.pillOn]}>
        <Text numberOfLines={1} style={[styles.pillText, on && styles.pillTextOn]}>{option}</Text>
      </Pressable>;
    })}
  </View>;
}

/** 칩 — 5개 이상이거나 여러 개 고를 때. 알약, 고르면 먹색 */
export function Chips({ options, selected, onSelect }: { options: readonly string[]; selected: string | readonly string[]; onSelect: (v: string) => void }) {
  return <View style={styles.chips}>
    {options.map(option => {
      const on = typeof selected === 'string' ? selected === option : selected.includes(option);
      return <Pressable key={option} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => onSelect(option)}
        style={({ pressed }) => [styles.chip, on && styles.chipOn, pressed && !on && styles.chipPressed]}>
        <Text style={[styles.chipText, on && styles.chipTextOn]}>{option}</Text>
      </Pressable>;
    })}
  </View>;
}

/** 개수에 따라 알약 막대 또는 칩 */
export function Choice({ options, selected, onSelect, multiple = false, label }: { options: readonly string[]; selected: string | readonly string[]; onSelect: (v: string) => void; multiple?: boolean; label?: string }) {
  if (choiceKind(options, multiple || typeof selected !== 'string') === 'pill' && typeof selected === 'string')
    return <PillChoice options={options} value={selected} onChange={onSelect} label={label} />;
  return <Chips options={options} selected={selected} onSelect={onSelect} />;
}

/** 밑줄형 탭 — 화면을 나눈다. 고른 탭은 굵은 먹색 + 밑줄 2 */
export function Tabs<T extends string>({ tabs, value, onChange, dot }: { tabs: readonly { key: T; label: string }[]; value: T; onChange: (v: T) => void; dot?: readonly T[] }) {
  return <View accessibilityRole="tablist" style={styles.tabs}>
    {tabs.map(tab => {
      const on = tab.key === value;
      return <Pressable key={tab.key} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} onPress={() => onChange(tab.key)} style={styles.tab}>
        <View style={styles.tabLabel}>
          <Text style={[styles.tabText, on && styles.tabTextOn]}>{tab.label}</Text>
          {dot?.includes(tab.key) && <View accessible={false} style={styles.tabDot} />}
        </View>
        {on && <View style={styles.tabBar} />}
      </Pressable>;
    })}
  </View>;
}

/** 세그먼트 — 같은 화면 안에서 보기만 바꾼다 */
export function Segmented<T extends string>({ items, value, onChange }: { items: readonly { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return <View accessibilityRole="tablist" style={styles.segment}>
    {items.map(item => {
      const on = item.key === value;
      return <Pressable key={item.key} accessibilityRole="tab" accessibilityState={{ selected: on }} aria-selected={on} onPress={() => onChange(item.key)}
        style={[styles.segmentItem, on && styles.segmentOn]}>
        <Text numberOfLines={1} style={[styles.segmentText, on && styles.segmentTextOn]}>{item.label}</Text>
      </Pressable>;
    })}
  </View>;
}

/** 동그라미 체크 24 — 켜지면 코랄 원에 흰 체크 */
export function CheckCircle({ checked, size = 24 }: { checked: boolean; size?: number }) {
  return <View accessible={false} style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }, checked && styles.circleOn]}>
    <Ionicons name="checkmark" size={size * 0.62} color={checked ? COLORS.onMark : COLORS.lineStrong} />
  </View>;
}

/** 줄 체크 — 동그라미 없이 체크 표시만 (동의 목록 줄) */
export function CheckMark({ checked, size = 24 }: { checked: boolean; size?: number }) {
  return <Ionicons accessible={false} name="checkmark" size={size} color={checked ? COLORS.mark : COLORS.placeholder} />;
}

/** 체크박스와 이름표 한 줄 */
export function Checkbox({ label, checked, onChange, description }: { label: string; checked: boolean; onChange: (v: boolean) => void; description?: string }) {
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} accessibilityLabel={label} onPress={() => onChange(!checked)}
    hitSlop={{ top: 6, bottom: 6 }} style={({ pressed }) => [styles.checkRow, pressed && styles.shrink]}>
    <CheckCircle checked={checked} />
    <View style={styles.checkText}>
      <Text style={[TYPE.body, { color: COLORS.ink }]}>{label}</Text>
      {!!description && <Text style={styles.help}>{description}</Text>}
    </View>
  </Pressable>;
}

/** 켜고 끄기 50×30 — 기기마다 모양이 같도록 직접 그린다. 켜짐 코랄 */
export function Switch({ value, onValueChange, disabled, accessibilityLabel }: { value: boolean; onValueChange?: (v: boolean) => void; disabled?: boolean; accessibilityLabel?: string }) {
  return <Pressable accessibilityRole="switch" accessibilityLabel={accessibilityLabel} accessibilityState={{ checked: value, disabled }} aria-checked={value}
    disabled={disabled} onPress={() => onValueChange?.(!value)} hitSlop={8}
    style={({ pressed }) => [styles.switch, value && styles.switchOn, disabled && styles.switchOff, pressed && styles.shrinkSmall]}>
    <View style={[styles.knob, value && styles.knobOn]} />
  </Pressable>;
}

/** 동의 목록의 "전체 동의" — 회색 상자 안 줄 체크 + 18 굵게 */
export function AgreeAll({ label, hint, checked, onPress, mixed }: { label: string; hint?: string; checked: boolean; onPress: () => void; mixed?: boolean }) {
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: mixed ? 'mixed' : checked }} aria-checked={mixed ? 'mixed' : checked}
    accessibilityLabel={hint ? `${label}, ${hint}` : label} onPress={onPress}
    style={({ pressed }) => [styles.agreeAll, pressed && styles.agreeAllPressed]}>
    <CheckMark checked={checked} />
    <Text style={styles.agreeAllText}>{label}</Text>
    {!!hint && <Text style={styles.help}>{hint}</Text>}
  </Pressable>;
}

/** 동의 목록 한 줄 — 줄 체크 + 15, 오른쪽 "보기" 화살표는 따로 눌린다 */
export function AgreeRow({ label, prefix, checked, onToggle, onOpen, openLabel }: { label: string; prefix?: string; checked: boolean; onToggle: () => void; onOpen?: () => void; openLabel?: string }) {
  return <View style={styles.agreeRow}>
    <Pressable accessibilityRole="checkbox" accessibilityState={{ checked }} aria-checked={checked} accessibilityLabel={prefix ? `${prefix}, ${label}` : label} onPress={onToggle}
      style={({ pressed }) => [styles.agreeToggle, pressed && styles.agreeTogglePressed]}>
      <CheckMark checked={checked} size={22} />
      <Text style={styles.agreeText}>{!!prefix && <Text style={styles.agreePrefix}>{prefix}  </Text>}{label}</Text>
    </Pressable>
    {onOpen && <Pressable accessibilityRole="button" accessibilityLabel={openLabel ?? `${label} 보기`} onPress={onOpen} hitSlop={8} style={styles.agreeOpen}>
      <Ionicons name="chevron-forward" size={18} color={COLORS.placeholder} />
    </Pressable>}
  </View>;
}

const styles = StyleSheet.create({
  field: { gap: SPACE.s },
  labelRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.s },
  label: { ...TYPE.action, color: COLORS.ink },
  help: { fontSize: 13, lineHeight: 18, color: COLORS.sub },
  error: { fontSize: 13, lineHeight: 18, color: COLORS.danger },
  input: { ...TYPE.body, color: COLORS.ink, minHeight: 52, paddingHorizontal: SPACE.l, paddingVertical: 14, borderRadius: RADIUS.m,
    backgroundColor: COLORS.fill, borderWidth: 1.5, borderColor: 'transparent' },
  multiline: { minHeight: 120 },
  focused: { backgroundColor: COLORS.bg, borderColor: COLORS.ink },
  invalid: { borderColor: COLORS.danger, backgroundColor: COLORS.dangerWeak },
  readOnly: { color: COLORS.sub },
  line: { fontSize: 22, lineHeight: 31, fontWeight: '600', color: COLORS.ink, paddingVertical: SPACE.xs, borderBottomWidth: 2, borderBottomColor: COLORS.line },
  lineFocused: { borderBottomColor: COLORS.ink },
  select: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  selectPressed: { borderColor: COLORS.lineStrong },
  pill: { flexDirection: 'row', height: 48, padding: SPACE.xs, borderRadius: 24, backgroundColor: COLORS.fill },
  pillItem: { flex: 1, minWidth: 0, alignItems: 'center', justifyContent: 'center', borderRadius: 20, paddingHorizontal: SPACE.xs },
  pillOn: { backgroundColor: COLORS.bg, shadowColor: '#000', shadowOpacity: 0.09, shadowRadius: 2, shadowOffset: { width: 1, height: 1 }, elevation: 1 },
  pillText: { ...TYPE.body, fontWeight: '500', color: COLORS.sub },
  pillTextOn: { fontWeight: '600', color: COLORS.ink },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.s },
  chip: { paddingHorizontal: 14, paddingVertical: SPACE.s, borderRadius: RADIUS.pill, backgroundColor: COLORS.fill },
  chipOn: { backgroundColor: COLORS.ink },
  chipPressed: { backgroundColor: COLORS.line },
  chipText: { ...TYPE.supporting, color: COLORS.ink },
  chipTextOn: { color: COLORS.onInk, fontWeight: '600' },
  tabs: { flexDirection: 'row', paddingHorizontal: SPACE.lx, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: COLORS.line },
  tab: { flex: 1, alignItems: 'center', paddingTop: SPACE.m, paddingBottom: 14, paddingHorizontal: SPACE.s },
  tabLabel: { flexDirection: 'row', alignItems: 'flex-start', gap: 2 },
  tabText: { ...TYPE.body, fontWeight: '600', color: COLORS.placeholder },
  tabTextOn: { fontWeight: '700', color: COLORS.ink },
  tabDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: COLORS.mark, marginTop: 2 },
  tabBar: { position: 'absolute', left: SPACE.s, right: SPACE.s, bottom: -StyleSheet.hairlineWidth, height: 2, borderRadius: 1, backgroundColor: COLORS.ink },
  segment: { flexDirection: 'row', paddingVertical: SPACE.xs, paddingHorizontal: 5, borderRadius: 15, backgroundColor: COLORS.fill },
  segmentItem: { flex: 1, minWidth: 0, alignItems: 'center', paddingVertical: 7, paddingHorizontal: SPACE.s, borderRadius: RADIUS.s },
  segmentOn: { backgroundColor: COLORS.bg, shadowColor: '#000', shadowOpacity: 0.09, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segmentText: { ...TYPE.supporting, fontWeight: '500', color: COLORS.sub },
  segmentTextOn: { fontWeight: '600', color: COLORS.ink },
  circle: { alignItems: 'center', justifyContent: 'center', borderWidth: 2, borderColor: COLORS.line },
  circleOn: { backgroundColor: COLORS.mark, borderColor: COLORS.mark },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: SPACE.m, minHeight: 36, alignSelf: 'flex-start' },
  checkText: { flexShrink: 1, gap: 2 },
  shrink: { transform: [{ scale: 0.97 }] },
  shrinkSmall: { transform: [{ scale: 0.96 }] },
  switch: { width: 50, height: 30, borderRadius: 15, backgroundColor: COLORS.lineStrong, justifyContent: 'center', paddingHorizontal: 3 },
  switchOn: { backgroundColor: COLORS.mark },
  switchOff: { opacity: 0.3 },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: COLORS.bg, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 2 },
  knobOn: { alignSelf: 'flex-end' },
  agreeAll: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, paddingVertical: SPACE.l, paddingHorizontal: SPACE.l, borderRadius: RADIUS.l, backgroundColor: COLORS.fill },
  agreeAllPressed: { backgroundColor: COLORS.line },
  agreeAllText: { fontSize: 18, lineHeight: 27, fontWeight: '600', color: COLORS.ink, flexShrink: 1 },
  agreeRow: { flexDirection: 'row', alignItems: 'center' },
  agreeToggle: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: SPACE.s, minHeight: 48, paddingVertical: SPACE.s, paddingLeft: SPACE.l, borderRadius: RADIUS.s },
  agreeTogglePressed: { backgroundColor: COLORS.fill },
  agreeText: { fontSize: 15, lineHeight: 22, color: COLORS.ink, flexShrink: 1 },
  agreePrefix: { color: COLORS.sub },
  agreeOpen: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
});
