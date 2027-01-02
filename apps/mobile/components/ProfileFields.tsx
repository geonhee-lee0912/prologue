import { Ionicons } from '@expo/vector-icons';
import { useState, type ReactNode } from 'react';
import { Pressable, ScrollView, StyleSheet, View, type TextInputProps } from 'react-native';
import { areaLabel, profileAreas } from '../domain/profile-areas';
import { religionOptions } from '../domain/signup-profile';
import { COLORS as c, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';
import { Checkbox, Choice, PillChoice, SelectField, Sheet, TextField } from './ds';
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
    <Text style={s.fieldLabel}>{title}</Text>
    <View style={s.fieldContents}>{children}</View>
  </View>;
}

/** 입력 칸 — 디자인 시스템 TextField (옅은 회색 바탕, 높이 52) */
export function Input(props: TextInputProps) {
  return <TextField {...props} />;
}

type ChoiceColumns = 1 | 2 | 3;
type ChoiceProps = {
  options: readonly string[];
  selected: string | string[];
  onSelect: (value: string) => void;
  columns?: ChoiceColumns;
};

/** 2~4개 중 하나는 알약 막대, 그 밖(여러 개 고르기 포함)은 칩. columns 는 예전 이름이라 쓰지 않는다 */
export function Choices({ options, selected, onSelect }: ChoiceProps) {
  return <Choice options={options} selected={selected} onSelect={onSelect} />;
}

export function ChoiceField({ title, options, value, onChange, columns }: { title: string; options: string[]; value: string; onChange: (v: string) => void; columns?: ChoiceColumns }) {
  return <Field title={title}><Choices options={options} selected={value} onSelect={onChange} columns={columns} /></Field>;
}

function SelectButton({ label, text, open, onPress }: { label: string; text: string; open: boolean; onPress: () => void }) {
  return <SelectField label={label} value={text} open={open} onPress={onPress} />;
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
    <Sheet visible={open} onClose={() => setOpen(false)} title="MBTI"
      footer={<Button label="완료" disabled={!unknown && letters.join('').length !== 4}
        onPress={() => { onChange(unknown ? '모르겠어요' : letters.join('')); setOpen(false); }} />}>
      <View style={s.mbtiBody}>
        {mbtiPairs.map((pair, i) => <PillChoice key={pair[0]} label={`MBTI ${i + 1}번째`} options={pair}
          value={unknown ? '' : pair.find(name => name[0] === letters[i]) ?? ''}
          onChange={name => { setUnknown(false); setLetters(previous => previous.map((letter, index) => index === i ? name[0] : letter)); }} />)}
        <Check label="모르겠어요" value={unknown} onChange={setUnknown} />
      </View>
    </Sheet>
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
    <Sheet visible={open} onClose={close} title="종교" description="종교를 등록하지 않아도 가입과 갈피 대화를 이용할 수 있어요."
      footer={<Button label={draft === null ? '확인' : '동의하고 저장'} onPress={() => { onSave(draft); close(); }} />}>
      <View style={s.religionBody}>
        <Choices options={[none, ...religionOptions]} selected={draft ?? none}
          onSelect={next => setDraft(next === none ? null : next)} />
      </View>
    </Sheet>
  </Field>;
}

export function Check({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  return <Checkbox label={label} checked={value} onChange={onChange} />;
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
      style={[s.option, selected && s.selectedOption]}><Text style={selected ? s.selectedText : s.meta}>{text}</Text></Pressable>;
  }
  return <View style={s.field}>
    {inline && <Text style={s.fieldLabel}>{label}</Text>}
    <SelectButton label={label} text={value || (inline ? '지역 선택' : label)} open={open} onPress={start} />
    <Sheet visible={open} onClose={() => setOpen(false)} title={label} height={0.58} scroll={false}>
      <View style={s.columns}>
        <ScrollView style={s.regions}>{regions.map(name => item(name, name === region, () => setRegion(name)))}</ScrollView>
        <ScrollView key={region} style={s.districts}>{profileAreas[region].split(' ').map(name => {
          const area = areaLabel(region, name);
          return item(name, value === area, () => { onSelect(area); setOpen(false); });
        })}</ScrollView>
      </View>
    </Sheet>
  </View>;
}

const s = StyleSheet.create({
  mbtiBody: { paddingHorizontal: SPACE.xl, gap: SPACE.m },
  religionBody: { paddingHorizontal: SPACE.xl, paddingBottom: SPACE.s },
  columns: { flex: 1, flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth, borderColor: c.line },
  regions: { flex: 1, backgroundColor: c.fill }, districts: { flex: 2 },
  option: { minHeight: 48, paddingHorizontal: SPACE.xl, justifyContent: 'center' }, selectedOption: { backgroundColor: c.bg },
  row: { flexDirection: 'row', gap: SPACE.l, alignItems: 'center', minHeight: 56, paddingVertical: SPACE.l },
  rowText: { flex: 1, gap: 2 }, editor: { gap: SPACE.xl, paddingBottom: SPACE.xl },
  group: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: c.line },
  field: { gap: SPACE.s },
  fieldContents: { gap: SPACE.m },
  label: { ...TYPE.label, color: c.ink },
  fieldLabel: { ...TYPE.action, color: c.ink },
  meta: { ...TYPE.supporting, color: c.sub },
  selectedText: { ...TYPE.label, color: c.ink },
});
