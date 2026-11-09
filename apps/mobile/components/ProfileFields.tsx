import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { areaLabel, profileAreas } from '../domain/profile-areas';
import { COLORS as c, RADIUS, SPACE, TYPE } from '../theme/tokens';
import { Text, TextInput } from './AppText';

type RowProps = { title: string; summary?: string; expanded: boolean; onPress: () => void };

function ProfileRow({ title, summary, expanded, onPress }: RowProps) {
  return <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={onPress} style={s.row}>
    <View style={s.rowText}>
      <Text style={s.label}>{title}</Text>
      {!!summary && <Text numberOfLines={2} style={s.meta}>{summary}</Text>}
    </View>
    <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={16} color={c.sub} />
  </Pressable>;
}

export function Group({ children, title, summary }: { children: ReactNode; title: string; summary?: string }) {
  const [expanded, setExpanded] = useState(false);
  return <View style={s.group}>
    <ProfileRow title={title} summary={summary} expanded={expanded} onPress={() => setExpanded(!expanded)} />
    {expanded && <View style={s.editor}>{children}</View>}
  </View>;
}

export function Field({ title, children }: { title: string; children: ReactNode }) {
  return <View style={s.field}>
    <Text style={s.label}>{title}</Text>
    {children}
  </View>;
}

export function Input(props: TextInputProps) {
  return <TextInput placeholderTextColor={c.sub} {...props} style={[s.input, props.style]} />;
}

export function Choices({ options, selected, onSelect }: { options: readonly string[]; selected: string | string[]; onSelect: (v: string) => void }) {
  return <View style={s.choices}>{options.map(label => {
    const active = typeof selected === 'string' ? selected === label : selected.includes(label);
    return <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: active }}
      onPress={() => onSelect(label)} style={[s.chip, active && s.activeChip]}>
      <Text style={[s.chipText, active && s.activeText]}>{label}</Text>
    </Pressable>;
  })}</View>;
}

export function ChoiceField({ title, options, value, onChange }: { title: string; options: string[]; value: string; onChange: (v: string) => void }) {
  return <Field title={title}><Choices options={options} selected={value} onSelect={onChange} /></Field>;
}

function SelectButton({ label, text, open, onPress }: { label: string; text: string; open: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label + ', ' + text} accessibilityState={{ expanded: open }}
    style={s.selectButton} onPress={onPress}>
    <Text style={s.selectValue}>{text}</Text>
    <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={c.sub} />
  </Pressable>;
}

export function DropdownField({ title, options, value, onChange }: { title: string; options: string[]; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  return <Field title={title}>
    <SelectButton label={title} text={value || '선택해 주세요'} open={open} onPress={() => setOpen(!open)} />
    {open && <View style={s.dropdown}><Choices options={options} selected={value}
      onSelect={option => { onChange(option); setOpen(false); }} /></View>}
  </Field>;
}

export function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: value }} onPress={() => onChange(!value)} style={s.check}>
    <Ionicons name={value ? 'checkbox' : 'square-outline'} size={19} color={value ? c.mark : c.sub} />
    <Text style={s.meta}>{label}</Text>
  </Pressable>;
}

export function AreaSelect({ label, value, inline, onSelect }: { label: string; value?: string; inline?: boolean; onSelect: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const regions = Object.keys(profileAreas);
  const [region, setRegion] = useState(regions[0]);
  function start() {
    setRegion(regions.find(item => value?.startsWith(item)) ?? regions[0]);
    setOpen(true);
  }
  function item(text: string, selected: boolean, onPress: () => void) {
    return <Pressable key={text} accessibilityRole="button" accessibilityState={{ selected }} onPress={onPress}
      style={[s.option, selected && s.selectedOption]}><Text style={selected ? s.label : s.meta}>{text}</Text></Pressable>;
  }
  return <View style={s.field}>
    {inline && <Text style={s.label}>{label}</Text>}
    <SelectButton label={label} text={value || (inline ? '지역 선택' : label)} open={open} onPress={start} />
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={s.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="닫기" style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
        <SafeAreaView edges={['bottom']} style={s.areaSheet}>
          <View style={s.sheetHeader}><Text accessibilityRole="header" style={TYPE.heading}>{label}</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="닫기" onPress={() => setOpen(false)} style={s.option}>
              <Ionicons name="close" size={20} color={c.ink} /></Pressable></View>
          <View style={s.columns}>
            <ScrollView style={s.regions}>{regions.map(name => item(name, name === region, () => setRegion(name)))}</ScrollView>
            <ScrollView key={region} style={s.districts}>{profileAreas[region].split(' ').map(name => {
              const area = areaLabel(region, name);
              return item(name, value === area, () => { onSelect(area); setOpen(false); });
            })}</ScrollView>
          </View>
        </SafeAreaView>
      </View>
    </Modal>
  </View>;
}

const s = StyleSheet.create({
  selectButton: { minHeight: 46, paddingHorizontal: SPACE.m, borderWidth: 1, borderColor: c.line, borderRadius: RADIUS.chip,
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  selectValue: { ...TYPE.body, color: c.ink }, dropdown: { padding: SPACE.s, borderRadius: RADIUS.chip, backgroundColor: c.fill },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.32)' },
  areaSheet: { height: '58%', width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: c.bg, borderTopLeftRadius: RADIUS.card, borderTopRightRadius: RADIUS.card },
  sheetHeader: { paddingLeft: SPACE.l, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  columns: { flex: 1, flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line },
  regions: { flex: 1, backgroundColor: c.fill }, districts: { flex: 2 },
  option: { minHeight: 44, paddingHorizontal: SPACE.l, justifyContent: 'center' }, selectedOption: { backgroundColor: c.bg, borderLeftWidth: 2, borderColor: c.mark },
  row: { flexDirection: 'row', gap: SPACE.l, alignItems: 'center', minHeight: 52, paddingVertical: SPACE.m },
  rowText: { flex: 1, gap: SPACE.xs }, editor: { gap: SPACE.m, paddingBottom: SPACE.l },
  group: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line },
  field: { gap: SPACE.s },
  label: { ...TYPE.label, color: c.ink },
  meta: { ...TYPE.supporting, color: c.sub },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.s },
  chip: { paddingHorizontal: SPACE.m, paddingVertical: SPACE.s, borderRadius: RADIUS.chip, borderWidth: 1, borderColor: c.line },
  chipText: { ...TYPE.supporting, color: c.sub }, activeChip: { backgroundColor: c.ink, borderColor: c.ink }, activeText: { color: c.bg },
  input: { ...TYPE.body, color: c.ink, minHeight: 46, paddingHorizontal: SPACE.m, paddingVertical: SPACE.s, borderRadius: RADIUS.chip, borderWidth: 1, borderColor: c.line },
  check: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, minHeight: 36 },
});
