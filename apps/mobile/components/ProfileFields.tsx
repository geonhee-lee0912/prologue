import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, View, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { areaLabel, profileAreas } from '../domain/profile-areas';
import { religionOptions } from '../domain/signup-profile';
import { COLORS as c, RADIUS, SPACE, TYPE } from '../theme/tokens';
import { Text, TextInput } from './AppText';
import { profileSheetEdges } from './profile-sheet-insets';
import { Button } from './ui';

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
    <View style={s.fieldContents}>{children}</View>
  </View>;
}

export function Input(props: TextInputProps) {
  return <TextInput placeholderTextColor={c.sub} {...props} style={[s.input, props.style]} />;
}

type ChoiceColumns = 1 | 2 | 3;
type ChoiceProps = {
  options: readonly string[];
  selected: string | string[];
  onSelect: (value: string) => void;
  columns?: ChoiceColumns;
};

export function Choices({ options, selected, onSelect, columns = 3 }: ChoiceProps) {
  const rows = [];
  for (let start = 0; start < options.length; start += columns) {
    const row = options.slice(start, start + columns);
    rows.push(<View key={row[0]} style={s.choiceRow}>
      {row.map(label => {
        const active = typeof selected === 'string' ? selected === label : selected.includes(label);
        return <Pressable key={label} accessibilityRole="button" accessibilityState={{ selected: active }}
          onPress={() => onSelect(label)} style={[s.chip, s.choiceCell, active && s.activeChip]}>
          <Text style={[s.chipText, columns > 1 && s.centeredLabel, active && s.activeText]}>{label}</Text>
        </Pressable>;
      })}
      {Array.from({ length: columns - row.length }, (_, index) =>
        <View key={index} style={s.emptyCell} />)}
    </View>);
  }
  return <View style={s.field}>{rows}</View>;
}

export function ChoiceField({ title, options, value, onChange, columns }: { title: string; options: string[]; value: string; onChange: (v: string) => void; columns?: ChoiceColumns }) {
  return <Field title={title}><Choices options={options} selected={value} onSelect={onChange} columns={columns} /></Field>;
}

function SelectButton({ label, text, open, onPress }: { label: string; text: string; open: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={label + ', ' + text} accessibilityState={{ expanded: open }}
    style={s.selectButton} onPress={onPress}>
    <Text style={s.selectValue}>{text}</Text>
    <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={16} color={c.sub} />
  </Pressable>;
}

const mbtiPairs = [['E 외향', 'I 내향'], ['S 감각', 'N 직관'], ['T 사고', 'F 감정'], ['J 판단', 'P 인식']];

export function MbtiField({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const [open, setOpen] = useState(false);
  const [letters, setLetters] = useState<string[]>([]);
  const [unknown, setUnknown] = useState(false);
  function start() {
    setLetters(mbtiPairs.map((pair, i) => pair.some(name => name[0] === value[i]) ? value[i] : ''));
    setUnknown(value === '모르겠어요');
    setOpen(true);
  }
  return <Field title="MBTI">
    <SelectButton label="MBTI" text={value || '선택해 주세요'} open={open} onPress={start} />
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
      <View style={s.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="닫기" style={StyleSheet.absoluteFill} onPress={() => setOpen(false)} />
        <SafeAreaView edges={profileSheetEdges} style={[s.sheet, s.mbtiSheet]}>
          <View style={s.sheetHeader}><Text accessibilityRole="header" style={TYPE.heading}>MBTI</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="닫기" onPress={() => setOpen(false)} style={s.option}>
              <Ionicons name="close" size={20} color={c.ink} /></Pressable></View>
          <ScrollView contentContainerStyle={s.mbtiBody}>
            {mbtiPairs.map((pair, i) => <View key={pair[0]} style={s.choices}>{pair.map(name => {
              const selected = !unknown && letters[i] === name[0];
              return <Pressable key={name} accessibilityRole="button" accessibilityState={{ selected }}
                style={[s.chip, s.mbtiOption, selected && s.activeChip]} onPress={() => {
                  setUnknown(false); setLetters(previous => previous.map((letter, index) => index === i ? name[0] : letter));
                }}><Text style={[s.chipText, selected && s.activeText]}>{name}</Text></Pressable>;
            })}</View>)}
            <Check label="모르겠어요" value={unknown} onChange={setUnknown} />
          </ScrollView>
          <View style={s.mbtiFooter}><Button label="완료" disabled={!unknown && letters.join('').length !== 4}
            onPress={() => { onChange(unknown ? '모르겠어요' : letters.join('')); setOpen(false); }} /></View>
        </SafeAreaView>
      </View>
    </Modal>
  </Field>;
}

export function ReligionField({ value, onSave, title = '종교' }: { value: string | null; onSave: (value: string | null) => void; title?: string }) {
  const none = '등록 안 함';
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string | null>(null);
  function close() {
    setOpen(false);
    setDraft(null);
  }
  return <Field title={title}>
    <SelectButton label="종교" text={value ?? none} open={open} onPress={() => { setDraft(value); setOpen(true); }} />
    <Modal visible={open} transparent animationType="fade" onRequestClose={close}>
      <View style={s.overlay}>
        <Pressable accessibilityRole="button" accessibilityLabel="닫기" style={StyleSheet.absoluteFill} onPress={close} />
        <SafeAreaView edges={profileSheetEdges} style={[s.sheet, s.mbtiSheet]}>
          <View style={s.sheetHeader}><Text accessibilityRole="header" style={TYPE.heading}>종교</Text>
            <Pressable accessibilityRole="button" accessibilityLabel="닫기" onPress={close} style={s.option}>
              <Ionicons name="close" size={20} color={c.ink} /></Pressable></View>
          <ScrollView contentContainerStyle={s.religionBody}>
            <Text style={s.meta}>종교를 등록하지 않아도 가입과 갈피 대화를 이용할 수 있어요.</Text>
            <Choices options={[none, ...religionOptions]} selected={draft ?? none}
              onSelect={next => setDraft(next === none ? null : next)} />
          </ScrollView>
          <View style={s.religionFooter}><Button label={draft === null ? '확인' : '동의하고 저장'}
            onPress={() => { onSave(draft); close(); }} /></View>
        </SafeAreaView>
      </View>
    </Modal>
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
        <SafeAreaView edges={profileSheetEdges} style={[s.sheet, s.areaSheet]}>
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
  selectValue: { ...TYPE.body, color: c.ink },
  overlay: { flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.32)' },
  sheet: { width: '100%', maxWidth: 520, alignSelf: 'center', backgroundColor: c.bg, paddingTop: SPACE.s, borderTopLeftRadius: RADIUS.card, borderTopRightRadius: RADIUS.card },
  areaSheet: { height: '58%' }, mbtiSheet: { maxHeight: '85%' },
  mbtiBody: { paddingHorizontal: SPACE.l, gap: SPACE.s }, mbtiOption: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 44 },
  mbtiFooter: { flexDirection: 'row', padding: SPACE.l, paddingTop: SPACE.s },
  religionBody: { paddingHorizontal: SPACE.l, gap: SPACE.l, paddingBottom: SPACE.l },
  religionFooter: { flexDirection: 'row', marginHorizontal: SPACE.l, paddingVertical: SPACE.l, borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line },
  sheetHeader: { paddingLeft: SPACE.l, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  columns: { flex: 1, flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line },
  regions: { flex: 1, backgroundColor: c.fill }, districts: { flex: 2 },
  option: { minHeight: 44, paddingHorizontal: SPACE.l, justifyContent: 'center' }, selectedOption: { backgroundColor: c.bg, borderLeftWidth: 2, borderColor: c.mark },
  row: { flexDirection: 'row', gap: SPACE.l, alignItems: 'center', minHeight: 52, paddingVertical: SPACE.m },
  rowText: { flex: 1, gap: SPACE.xs }, editor: { gap: SPACE.m, paddingBottom: SPACE.l },
  group: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line },
  field: { gap: SPACE.s },
  fieldContents: { gap: SPACE.m },
  label: { ...TYPE.label, color: c.ink },
  meta: { ...TYPE.supporting, color: c.sub },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: SPACE.s },
  choiceRow: { flexDirection: 'row', gap: SPACE.s },
  choiceCell: { flex: 1, minWidth: 0, minHeight: 44, justifyContent: 'center' },
  emptyCell: { flex: 1, paddingHorizontal: SPACE.m, borderWidth: 1, borderColor: 'transparent' },
  centeredLabel: { textAlign: 'center' },
  chip: { paddingHorizontal: SPACE.m, paddingVertical: SPACE.s, borderRadius: RADIUS.chip, borderWidth: 1, borderColor: c.line },
  chipText: { ...TYPE.supporting, color: c.sub }, activeChip: { backgroundColor: c.ink, borderColor: c.ink }, activeText: { color: c.bg },
  input: { ...TYPE.body, color: c.ink, minHeight: 46, paddingHorizontal: SPACE.m, paddingVertical: SPACE.s, borderRadius: RADIUS.chip, borderWidth: 1, borderColor: c.line },
  check: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s, minHeight: 36 },
});
