import {
  activityOptions, detailLabels, marriageLabel, marriageOptions, paceLabel, profilePhotoLimit,
  type DetailKey, type SignupProfile, emptyProfile,
} from '@prologue/shared';

// 기본 프로필의 모양·선택지·필수 항목 검사는 서버와 같이 쓰려고 공유 패키지로 옮겼다 (가입 연결 설계 2026-12-19 6.4)
export {
  activityOptions, childrenOptions, detailLabels, drinkingChoices, drinkingOptions, educationKeys, educationLevels, emptyProfile,
  introductionLimit, isBasicProfileComplete, livesWithChildrenOptions, marriageOptions, mbtiOptions, profileIssues, profilePhotoLimit,
  raisesChildrenOptions, relationshipPaceOptions, religionOptions, smokingOptions, validAgeRange,
  type Detail, type DetailKey, type SignupProfile,
} from '@prologue/shared';

export function reorderProfilePhotos(photos: string[], from: number, to: number) {
  if (from < 0 || to < 0 || from >= photos.length || to >= photos.length || from === to) return photos;
  const ordered = [...photos];
  ordered.splice(to, 0, ...ordered.splice(from, 1));
  return ordered;
}

export function activityLine(p: SignupProfile) {
  return [p.activity.trim(), p.field?.trim()].filter(Boolean).join(' · ');
}

export function editableProfile(saved?: SignupProfile | null): SignupProfile {
  const profile = { ...emptyProfile, ...saved };
  profile.marriage = marriageLabel(profile.marriage);
  profile.relationshipPace = paceLabel(profile.relationshipPace);
  if (!marriageOptions.includes(profile.marriage)) profile.marriage = '';
  if (profile.activity && !activityOptions.includes(profile.activity)) {
    return { ...profile, activity: '', field: activityLine(profile) };
  }
  return profile;
}

export function introductionFacts(p: SignupProfile) {
  const pace = paceLabel(p.relationshipPace);
  return [p.smoking, marriageLabel(p.marriage), p.children && '자녀 ' + p.children,
    p.children === '있음' && p.livesWithChildren && '자녀 동거 · ' + p.livesWithChildren,
    p.children === '있음' && p.raisesChildren && '직접 양육 · ' + p.raisesChildren,
    p.drinking && '음주 · ' + p.drinking,
    pace && '연애를 시작할 때 · ' + pace].filter((v): v is string => !!v);
}

export function letterDetails(p: SignupProfile, format: 'text' | 'labeled' = 'text'): string[] {
  const details = (Object.keys(detailLabels) as DetailKey[]).flatMap(key => {
    const item = p.details[key];
    const value = item?.value.trim();
    return value && item?.visible ? [detailLabels[key] + ' · ' + value] : [];
  });
  if (p.height.trim()) details.push(p.height.trim() + 'cm');
  if (p.politicalView?.visible && p.politicalView.value.trim()) {
    details.push('정치 성향 · ' + p.politicalView.value.trim());
  }
  const addValues = (label: string, values: string[]) => {
    for (const value of values.map(text => text.trim()).filter(Boolean)) {
      details.push(format === 'labeled' ? label + ' · ' + value : value);
    }
  };
  if (p.showHobbies) addValues('취미', [...p.hobbies, p.hobbyNote]);
  addValues('추가 활동', p.activities.filter(item => item.visible).map(item => item.value));
  return details;
}

/** 공개 단계를 나눈다. 작성 중인 계정 정보·상대 조건 등은 결과에 복사하지 않는다. */
export function profileDisclosure(draft: SignupProfile, age: number) {
  const name = draft.introductionName?.trim() ?? '';
  const photos = draft.photos.filter(Boolean).slice(0, profilePhotoLimit);
  const photoUri = photos[0] ?? null;
  return {
    firstLetter: { name, photoUri },
    sharedProfile: {
      name, photoUri, additionalPhotoUris: photos.slice(1), age, area: draft.area.trim(),
      selfIntroduction: draft.selfIntroduction?.trim() ?? '',
      practical: [activityLine(draft), ...introductionFacts(draft)].filter(Boolean),
      allowedConditions: letterDetails(draft, 'labeled'), badges: [],
    },
  };
}
