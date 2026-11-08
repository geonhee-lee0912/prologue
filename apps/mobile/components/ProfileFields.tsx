import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type TextInputProps } from 'react-native';
import { COLORS as c, RADIUS, SPACE, TYPE } from '../theme/tokens';
import { Text, TextInput } from './AppText';

export function Group({ children, title, summary }: { children: ReactNode; title?: string; summary?: string }) {
  const [expanded, setExpanded] = useState(false);
  return <View style={s.group}>
    {title && <Pressable accessibilityRole="button" accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={s.choiceRow}>
      <Text style={s.toggle}>{title}</Text>
      {summary && <Text numberOfLines={1} style={s.summary}>{summary}</Text>}
      <Ionicons name={expanded ? 'chevron-up' : 'chevron-down'} size={18} color={c.sub} />
    </Pressable>}
    {(!title || expanded) && children}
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

export function ChoiceRow({ title, options, value, onChange }: { title: string; options: string[]; value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  return <View style={s.field}>
    <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={s.choiceRow}>
      <Text style={s.toggle}>{title}</Text>{!!value && <Text style={s.meta}>{value}</Text>}
      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={c.sub} />
    </Pressable>
    {open && <Choices options={options} selected={value} onSelect={v => { onChange(v); setOpen(false); }} />}
  </View>;
}

export function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: value }} onPress={() => onChange(!value)} style={s.check}>
    <Ionicons name={value ? 'checkbox' : 'square-outline'} size={19} color={value ? c.mark : c.sub} />
    <Text style={s.meta}>{label}</Text>
  </Pressable>;
}

/** 추천 지역을 탭하거나 목록에 없는 시·군·구를 검색어 그대로 선택한다. */
export function AreaSelect({ label, value, onSelect }: { label: string; value?: string; onSelect: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const term = query.trim();
  const options = ['서울 강남구', '서울 마포구', '경기 수원시', '인천 연수구', '부산 해운대구'].filter(area => area.includes(term));
  if (term && !options.includes(term)) options.push(term);
  function choose(area: string) { onSelect(area); setQuery(''); setOpen(false); }
  return <View style={s.field}>
    <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={s.choiceRow}>
      <Text style={s.toggle}>{label}</Text>{!!value && <Text style={s.summary} numberOfLines={1}>{value}</Text>}
      <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={c.sub} />
    </Pressable>
    {open && <><Input accessibilityLabel={label + ' 검색'} placeholder="시·군·구 입력" value={query} maxLength={32} onChangeText={setQuery} />
      <Choices options={options} selected={value || ''} onSelect={choose} /></>}
  </View>;
}

const s = StyleSheet.create({
  choiceRow: { flexDirection: 'row', gap: SPACE.s, alignItems: 'center', minHeight: 44 },
  group: { paddingVertical: SPACE.s, gap: SPACE.l, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line },
  field: { gap: SPACE.s },
  toggle: { ...TYPE.label, color: c.ink, flex: 1 }, label: { ...TYPE.label, color: c.ink },
  meta: { ...TYPE.supporting, color: c.sub }, summary: { ...TYPE.supporting, color: c.sub, maxWidth: '60%' },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.s },
  chip: { paddingHorizontal: SPACE.m, paddingVertical: SPACE.s, borderRadius: RADIUS.chip, borderWidth: 1, borderColor: c.line },
  chipText: { ...TYPE.supporting, color: c.sub }, activeChip: { backgroundColor: c.ink, borderColor: c.ink }, activeText: { color: c.bg },
  input: { ...TYPE.body, color: c.ink, minHeight: 46, paddingHorizontal: SPACE.m, paddingVertical: SPACE.s, borderRadius: RADIUS.chip, borderWidth: 1, borderColor: c.line },
  check: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, minHeight: 36 },
});
