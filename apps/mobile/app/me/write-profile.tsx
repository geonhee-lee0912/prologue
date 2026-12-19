import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { AreaSelect, Check, ChoiceField, Choices, MbtiField, ReligionField, Field, Group, Input } from '../../components/ProfileFields';
import { IntroductionPaper } from '../../components/IntroductionPaper';
import { ProfilePhotos } from '../../components/ProfilePhotos';
import { ProfileDisclosurePreview } from '../../components/ProfileDisclosurePreview';
import { IntroductionCriteriaFields } from '../../components/IntroductionCriteriaFields';
import { Button, Header, Screen } from '../../components/ui';
import { activityOptions, detailLabels, drinkingChoices, editableProfile, educationKeys, educationLevels, marriageOptions, profileIssues, relationshipPaceOptions, smokingOptions,
  childrenOptions, introductionLimit, livesWithChildrenOptions, raisesChildrenOptions, type DetailKey, type SignupProfile } from '../../domain/signup-profile';
import { authStorage } from '../../lib/auth-storage';
import { religionSave, saveProfileToServer, type SaveProfileResult } from '../../lib/profile-server';
import { liveProfileDeps } from '../../lib/profile-server-live';
import { useAppStore } from '../../state/app-store';
import { COLORS as c, RADIUS, SPACE, TYPE } from '../../theme/tokens';

const interests = ['산책', '맛집', '카페', '영화', '음악', '독서', '운동', '등산', '여행', '요리', '게임', '전시'];
const activityPrompts: Record<string, [string, string]> = {
  직장인: ['직무', '예: 서비스 기획'], 자영업: ['사업 분야', '예: 카페 운영'],
  프리랜서: ['활동 분야', '예: 일러스트'], 학생: ['공부하는 분야', '예: 산업 디자인'],
  '구직 중': ['관심 직무', '예: 콘텐츠 기획'], '휴식 중': ['요즘 하는 활동', '예: 자격증 공부'],
  기타: ['활동 분야', '예: 창작 활동'],
};
const detailKeys = (Object.keys(detailLabels) as DetailKey[]).filter(key => !educationKeys.some(education => education === key));

/** 저장 버튼이 왜 꺼져 있는지 — 남은 항목 수와 앞의 몇 개 이름 */
function remainingNote(issues: string[]) {
  const names = issues.slice(0, 2).join(', ') + (issues.length > 2 ? ' 등' : '');
  return `${issues.length}개 항목을 더 확인해 주세요\n${names}`;
}

/** 기본 정보 안의 작은 묶음 — 구분선 위아래 24 (docs/agent/typography.md) */
function SubSection({ title }: { title: string }) {
  return <View style={s.subSection}>
    <View style={s.divider} />
    <Text accessibilityRole="header" style={s.subTitle}>{title}</Text>
  </View>;
}

function toggle(list: string[], item: string) {
  return list.includes(item) ? list.filter(value => value !== item) : [...list, item];
}

function forgetServerPhoto(uri: string) {
  const { [uri]: _removed, ...rest } = useAppStore.getState().serverPhotoIds;
  useAppStore.getState().setServerPhotoIds(rest);
}

function saveFailureText(res: Exclude<SaveProfileResult, { kind: 'ok' }>): string {
  if (res.kind === 'photoFailed') return '사진 한 장을 올리지 못했어요. 다시 시도해 주세요.';
  if (res.kind === 'invalid') return res.issues.length ? `빠진 항목이 있어요: ${res.issues.join(', ')}` : '빠진 항목이 있어요. 확인해 주세요.';
  if (res.kind === 'expired') return '로그인이 끝났어요. 다시 로그인해 주세요.';
  if (res.kind === 'network') return '연결이 불안정해요. 다시 시도해 주세요.';
  return '저장하지 못했어요. 다시 시도해 주세요.';
}

export default function WriteProfileScreen() {
  const router = useRouter();
  const { mode } = useLocalSearchParams<{ mode?: string }>();
  const saved = useAppStore(s => s.signupProfile);
  const isSignup = mode !== 'edit' || !saved;
  const [signupReligion, setSignupReligion] = useState<string | null>(null);
  const religion = isSignup ? signupReligion : saved.religion?.value ?? null;
  const saveExistingReligion = useAppStore(s => s.saveReligionChoice);
  const save = useAppStore(s => s.saveSignupProfile);
  const age = useAppStore(s => s.me.age);
  const gender = useAppStore(s => s.me.gender);
  const [p, setProfile] = useState<SignupProfile>(() => editableProfile(saved));
  const [previewOpen, setPreviewOpen] = useState(false);
  const [activityDrafts, setActivityDrafts] = useState<Record<string, string>>({});
  const prompt = activityPrompts[p.activity];
  const level = p.details.educationLevel;
  const hasEducation = educationKeys.some(key => p.details[key]?.value);
  const [emailTouched, setEmailTouched] = useState(false);
  const [chosenDetails, setChosenDetails] = useState<DetailKey[]>(() => detailKeys.filter(key => p.details[key]));
  const issues = profileIssues(p);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  function update(changes: Partial<SignupProfile>) { setProfile(previous => ({ ...previous, ...changes })); }
  function chooseActivity(activity: string) {
    if (activity === p.activity) return;
    setActivityDrafts(previous => ({ ...previous, [p.activity]: p.field ?? '' }));
    update({ activity, field: activityDrafts[activity] ?? (p.activity ? '' : p.field) });
  }
  async function finish() {
    if (issues.length || saving) return;
    const cleaned = { ...p, field: p.field?.trim(), area: p.area.trim(), email: p.email.trim() };
    // 로그인한 계정이면 서버에 먼저 저장한다. 실패하면 입력은 그대로 두고 다시 시도하게 한다 (가입 연결 설계 6.4)
    if (await authStorage.getAccessToken()) {
      setSaving(true);
      setSaveError(null);
      const res = await saveProfileToServer(liveProfileDeps, {
        profile: { ...cleaned, religion: religion ? { value: religion, visible: false } : null },
        religionConsent: !!religion, politicalViewConsent: !!cleaned.politicalView,
        photoIds: useAppStore.getState().serverPhotoIds,
        onUploaded: (uri, id) => useAppStore.getState().setServerPhotoIds({ ...useAppStore.getState().serverPhotoIds, [uri]: id }),
        onRemoved: forgetServerPhoto,
      });
      setSaving(false);
      if (res.kind !== 'ok') return setSaveError(saveFailureText(res));
      useAppStore.getState().setServerPhotoIds(res.photoIds);
    }
    save(cleaned, religion);
    if (!isSignup && router.canGoBack()) { router.back(); return; }
    router.dismissTo('/friends');
  }
  // 수정 화면의 종교는 고르는 즉시 저장된다 — 서버에도 바로 보낸다(동의를 거두면 서버 칸도 바로 지워지게)
  async function saveReligionNow(value: string | null) {
    saveExistingReligion(value);
    const current = useAppStore.getState().signupProfile;
    if (!current || !(await authStorage.getAccessToken())) return;
    const res = await saveProfileToServer(liveProfileDeps, {
      ...religionSave(current, value, useAppStore.getState().serverPhotoIds),
      onUploaded: (uri, id) => useAppStore.getState().setServerPhotoIds({ ...useAppStore.getState().serverPhotoIds, [uri]: id }),
      onRemoved: forgetServerPhoto,
    });
    if (res.kind !== 'ok') setSaveError('종교 변경을 저장하지 못했어요. 아래 저장 버튼으로 다시 시도해 주세요.');
  }
  function smallAction(label: string, action: () => void) {
    return <Pressable accessibilityRole="button" onPress={action} style={s.smallAction}><Text style={s.action}>{label}</Text></Pressable>;
  }
  function sharedDetail(key: DetailKey) {
    const detail = p.details[key] ?? { value: '', visible: false };
    function change(value: string, visible: boolean) { update({ details: { ...p.details, [key]: { value, visible: !!value.trim() && visible } } }); }
    return <Field title={detailLabels[key]} key={key}>
      <Input accessibilityLabel={detailLabels[key]} value={detail.value} maxLength={100}
        placeholder={key === 'annualIncome' ? '예: 2025년, 4천만~5천만 원' : detailLabels[key] + ' 입력'} onChangeText={v => change(v, detail.visible)} />
      {!!detail.value.trim() && <Check label={detailLabels[key] + ' 편지에 공개'} value={detail.visible} onChange={v => change(detail.value, v)} />}
    </Field>;
  }
  return <Screen edges={['top', 'bottom']}>
    <KeyboardAvoidingView style={s.page} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Header title="내 기본 프로필" onBack={() => router.canGoBack() ? router.back() : router.replace('/a03-login?mode=signup&step=consent')}
        right={p.photos[0] ? <Pressable accessibilityRole="button" accessibilityLabel="상대에게 보이는 모습 미리보기"
          onPress={() => setPreviewOpen(true)} style={s.headerAction}><Text style={s.headerActionText}>미리보기</Text></Pressable> : undefined} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.body}>
        <IntroductionPaper photoTitle="내 사진" age={age} gender={gender} photo={<ProfilePhotos photos={p.photos}
          onChange={photos => update({ photos })} />}>
          {!isSignup && <View style={s.introSection}>
            <Field title="소개용 이름">
              <Input accessibilityLabel="소개용 이름" placeholder="첫 편지에 쓸 이름" maxLength={20}
                value={p.introductionName ?? ''} onChangeText={introductionName => update({ introductionName })} />
            </Field>
          </View>}
          <View style={s.introSection}>
            <View style={s.titleRow}>
              <Text accessibilityRole="header" style={s.sectionTitle}>내 소개</Text>
              <Text style={s.optional}>선택</Text>
            </View>
            <View style={s.introBox}>
              <Input accessibilityLabel="내 소개" multiline textAlignVertical="top" style={s.introInput} maxLength={introductionLimit}
                placeholder="소개 편지에 담고 싶은 이야기를 적어 주세요"
                value={p.selfIntroduction ?? ''} onChangeText={value => update({ selfIntroduction: value.slice(0, introductionLimit).replace(/[\uD800-\uDBFF]$/, '') })} />
              <Text style={s.introCount}>{p.selfIntroduction?.length ?? 0}/{introductionLimit}</Text>
            </View>
          </View>
          <Text accessibilityRole="header" style={s.sectionTitle}>내 기본 정보</Text>
          <View style={s.basicFields}>
            <Field title="현재 활동">
              <Choices options={activityOptions} selected={p.activity} onSelect={chooseActivity} />
              {prompt && <Field title={prompt[0]}>
                <Input accessibilityLabel={prompt[0]} placeholder={prompt[1]} maxLength={100}
                  value={p.field ?? ''} onChangeText={field => update({ field })} />
              </Field>}
            </Field>
            <Field title="키">
              <View>
                <Input accessibilityLabel="키(cm)" keyboardType="decimal-pad" maxLength={5} style={s.heightInput}
                  placeholder="예: 170" value={p.height} onChangeText={height => update({ height })} />
                <View pointerEvents="none" aria-hidden style={s.heightUnit}>
                  <Text style={s.unitText}>cm</Text>
                </View>
              </View>
            </Field>
            <AreaSelect inline label="주 생활권" value={p.area} onSelect={area => update({ area })} />
            <MbtiField value={p.mbti} onChange={mbti => update({ mbti })} />
            <SubSection title="연애와 생활" />
            <ChoiceField columns={1} title="연애를 시작할 때, 어떤 흐름이 편하세요?" options={relationshipPaceOptions} value={p.relationshipPace}
              onChange={relationshipPace => update({ relationshipPace })} />
            <ChoiceField title="흡연 여부" options={smokingOptions} value={p.smoking} onChange={smoking => update({ smoking })} />
            <ChoiceField columns={1} title="평소 술은 어느 정도 마시나요?" options={drinkingChoices(p.drinking)} value={p.drinking} onChange={drinking => update({ drinking })} />
            <SubSection title="그 밖의 정보" />
            <Field title="혼인 상태">
              <Choices options={marriageOptions} selected={p.marriage} onSelect={marriage => update({ marriage })} />
              {!!p.marriage && (p.marriage !== '미혼' || !!p.children) && (
                <Field title="자녀 여부"><Choices columns={2} options={childrenOptions} selected={p.children} onSelect={v => {
                  const children = p.children === v ? '' : v;
                  update({ children, livesWithChildren: children === '있음' ? p.livesWithChildren : '', raisesChildren: children === '있음' ? p.raisesChildren : '' });
                }} /></Field>
              )}
              {p.children === '있음' && <>
                <Field title="자녀와 함께 사나요?"><Choices columns={2} options={livesWithChildrenOptions} selected={p.livesWithChildren}
                  onSelect={v => update({ livesWithChildren: v === p.livesWithChildren ? '' : v })} /></Field>
                <Field title="직접 양육하나요?"><Choices columns={1} options={raisesChildrenOptions} selected={p.raisesChildren}
                  onSelect={v => update({ raisesChildren: v === p.raisesChildren ? '' : v })} /></Field>
              </>}
            </Field>
            <Field title="학력">
              <Choices columns={2} options={educationLevels} selected={level?.value ?? ''} onSelect={value =>
                update({ details: { ...p.details, educationLevel: { value, visible: level?.visible ?? false } } })} />
              {!!level?.value && <Check label="학력 구분 편지에 공개" value={level.visible}
                onChange={visible => update({ details: { ...p.details, educationLevel: { value: level.value, visible } } })} />}
              {hasEducation && educationKeys.filter(key => {
                if (key === 'educationLevel') return false;
                if (level?.value === '고등학교 이하' && (key === 'degree' || key === 'major')) return !!p.details[key]?.value;
                return true;
              }).map(sharedDetail)}
            </Field>
            <ReligionField title="종교 (선택)" value={religion} onSave={isSignup ? setSignupReligion : value => void saveReligionNow(value)} />
          </View>
        </IntroductionPaper>
        {!isSignup && <>
        <Group title="소개받고 싶은 상대" summary={[p.targetGender, p.anyAge ? '연령 무관' : (p.minAge && p.maxAge ? p.minAge + '~' + p.maxAge + '세' : '')].filter(Boolean).join(' · ')}>
          <Text style={s.copy}>갈피가 소개할 때 참고해요. 상대에게는 공개되지 않아요.</Text>
          <IntroductionCriteriaFields value={p} update={update} />
        </Group>
        <Group title="내 프로필 더 채우기">
          <Field title="정치 성향">
            <Text style={s.copy}>원하면 내 프로필에 기록할 수 있어요. 입력한 내용은 이번 앱 실행 동안만 보관해요. 건너뛰어도 가입과 소개를 이용할 수 있어요.</Text>
            <Check label="정치 성향을 내 프로필에 등록하는 데 동의해요" value={!!p.politicalView}
              onChange={consented => update({ politicalView: consented ? { value: '', visible: false } : null })} />
            {p.politicalView && <>
              <Input accessibilityLabel="정치 성향" placeholder="내 말로 짧게 적어 주세요" value={p.politicalView.value} maxLength={80}
                onChangeText={value => update({ politicalView: { value, visible: !!value.trim() && !!p.politicalView?.visible } })} />
              {!!p.politicalView.value.trim() && <Check label="내 소개 편지를 받는 상대에게 정치 성향을 공개해요"
                value={p.politicalView.visible} onChange={visible => update({ politicalView: { value: p.politicalView!.value, visible } })} />}
            </>}
          </Field>
          <Field title="취미·관심사"><Choices options={interests} selected={p.hobbies} onSelect={v => update({ hobbies: toggle(p.hobbies, v) })} />
            <Input accessibilityLabel="취미 한 줄 설명" placeholder="더 들려주고 싶은 취미 이야기" value={p.hobbyNote} onChangeText={hobbyNote => update({ hobbyNote })} />
            <Check label="고른 취미와 설명을 편지에 공개" value={p.showHobbies} onChange={showHobbies => update({ showHobbies })} />
          </Field>
          <Choices options={detailKeys.map(key => detailLabels[key])}
            selected={chosenDetails.map(key => detailLabels[key])} onSelect={label => {
              const key = detailKeys.find(item => detailLabels[item] === label)!;
              if (chosenDetails.includes(key)) {
                const details = { ...p.details }; delete details[key]; update({ details });
                setChosenDetails(chosenDetails.filter(item => item !== key));
              } else setChosenDetails([...chosenDetails, key]);
            }} />
          {chosenDetails.map(key => sharedDetail(key))}
          {p.activities.map((item, index) => <Field key={index} title={'추가 활동 ' + (index + 1)}>
            <Input accessibilityLabel={'추가 활동 ' + (index + 1)} value={item.value} placeholder="부업이나 다른 활동"
              onChangeText={value => update({ activities: p.activities.map((a, i) => i === index ? { ...a, value } : a) })} />
            <Check label="이 활동을 편지에 공개" value={item.visible}
              onChange={visible => update({ activities: p.activities.map((a, i) => i === index ? { ...a, visible } : a) })} />
            {smallAction('이 활동 삭제', () => update({ activities: p.activities.filter((_, i) => i !== index) }))}
          </Field>)}
          {smallAction('＋ 부업·다른 활동 추가', () => update({ activities: [...p.activities, { value: '', visible: false }] }))}
        </Group>
        <Group title="계정 정보">
          <Field title="이메일">
            <Input accessibilityLabel="이메일" placeholder="이메일 주소 (선택)" value={p.email} keyboardType="email-address"
              autoCapitalize="none" autoCorrect={false} onChangeText={email => update({ email })}
              onBlur={() => setEmailTouched(true)} />
            <Text style={s.copy}>{emailTouched && issues.includes('이메일') ? '이메일 주소의 형식을 확인해 주세요.' : '나만 볼 수 있어요.'}</Text>
          </Field>
        </Group>
        </>}
        {issues.length > 0 && <Text style={s.remaining} accessibilityLiveRegion="polite">{remainingNote(issues)}</Text>}
        {saveError && <Text style={s.saveError} accessibilityLiveRegion="polite">{saveError}</Text>}
        <View style={s.footer}>
          <Button label={saving ? '저장하고 있어요' : saveError ? '다시 시도' : isSignup ? '저장하고 홈으로' : '수정한 내용 저장'}
            disabled={issues.length > 0 || saving} onPress={() => void finish()} />
        </View>
        {isSignup && <Text style={s.footerNote}>취향과 나에 대한 이야기는 나중에 갈피와 채워가요.</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
    {previewOpen && <ProfileDisclosurePreview draft={p} age={age} onClose={() => setPreviewOpen(false)} />}
  </Screen>;
}

const s = StyleSheet.create({
  headerAction: { minHeight: 44, justifyContent: 'center', paddingHorizontal: SPACE.s },
  headerActionText: { ...TYPE.action, color: c.ink },
  page: { width: '100%', maxWidth: 520, alignSelf: 'center', flex: 1 },
  body: { paddingHorizontal: SPACE.xl, paddingBottom: SPACE.xl },
  copy: { ...TYPE.supporting, color: c.sub },
  sectionTitle: { ...TYPE.heading, color: c.ink, marginBottom: SPACE.s },
  introSection: { marginBottom: SPACE.xl + SPACE.s },
  introBox: { height: 120, borderWidth: 1, borderColor: c.line, borderRadius: RADIUS.chip },
  introInput: { flex: 1, borderWidth: 0, paddingTop: SPACE.m, paddingBottom: SPACE.xs },
  introCount: { ...TYPE.caption, color: c.sub, alignSelf: 'flex-end', marginRight: SPACE.m, marginBottom: SPACE.s },
  basicFields: { gap: SPACE.l },
  heightInput: { paddingRight: 52, textAlign: 'left' },
  heightUnit: { position: 'absolute', top: 0, bottom: 0, right: SPACE.m, justifyContent: 'center' },
  unitText: { ...TYPE.body, color: c.sub },
  line: { flexDirection: 'row', gap: SPACE.s, alignItems: 'center' }, number: { flex: 1 },
  smallAction: { minHeight: 40, justifyContent: 'center', alignSelf: 'flex-start' },
  action: { ...TYPE.action, color: c.mark }, footer: { flexDirection: 'row', marginTop: SPACE.l },
  footerNote: { ...TYPE.supporting, color: c.sub, textAlign: 'center', marginTop: SPACE.s },
  saveError: { ...TYPE.supporting, color: c.ink, marginTop: SPACE.l },
  titleRow: { flexDirection: 'row', alignItems: 'baseline', gap: SPACE.s },
  optional: { ...TYPE.supporting, color: c.sub },
  subSection: { gap: SPACE.xl, marginTop: SPACE.s },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: c.line },
  subTitle: { ...TYPE.heading, color: c.ink },
  remaining: { ...TYPE.supporting, color: c.sub, textAlign: 'center', marginTop: SPACE.xl },
});
