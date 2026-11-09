import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View, type TextInputProps } from 'react-native';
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

export function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return <Pressable accessibilityRole="checkbox" accessibilityState={{ checked: value }} onPress={() => onChange(!value)} style={s.check}>
    <Ionicons name={value ? 'checkbox' : 'square-outline'} size={19} color={value ? c.mark : c.sub} />
    <Text style={s.meta}>{label}</Text>
  </Pressable>;
}

/** 추천 지역을 탭하거나 목록에 없는 시·군·구를 검색어 그대로 선택한다. */
export function AreaSelect({ label, value, inline, onSelect }: { label: string; value?: string; inline?: boolean; onSelect: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const term = (inline ? value ?? '' : query).trim();
  const options = ['서울 강남구', '서울 마포구', '경기 수원시', '인천 연수구', '부산 해운대구'].filter(area => area.includes(term));
  if (inline) return <Field title={label}>
    <Input accessibilityLabel={label} placeholder="시·군·구 입력" value={value} maxLength={32} onChangeText={onSelect} />
    {!!term && !options.includes(term) && <Choices options={options} selected={value ?? ''} onSelect={onSelect} />}
  </Field>;
  if (term && !options.includes(term)) options.push(term);
  function choose(area: string) { onSelect(area); setQuery(''); setOpen(false); }
  return <View style={s.group}>
    <ProfileRow title={label} summary={value} expanded={open} onPress={() => setOpen(!open)} />
    {open && <View style={s.editor}><Input accessibilityLabel={label + ' 검색'} placeholder="시·군·구 입력" value={query} maxLength={32} onChangeText={setQuery} />
      <Choices options={options} selected={value || ''} onSelect={choose} /></View>}
  </View>;
}

const s = StyleSheet.create({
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
