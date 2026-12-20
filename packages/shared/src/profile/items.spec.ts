import { describe, expect, it } from 'vitest';
import { decodeChoice, encodeChoice, isProfileItemKey, PROFILE_ITEMS, type ProfileItemKey } from './items';
import { previousDrinkingOptions } from './basic-profile';

describe('프로필 항목 목록과 값 코드', () => {
  it('흡연 코드는 갈피 버튼과 같다', () => {
    expect(encodeChoice('smoking', '비흡연')).toBe('no');
    expect(encodeChoice('smoking', '안 피워요')).toBe('no');
    expect(encodeChoice('smoking', '가끔 흡연')).toBe('sometimes');
    expect(encodeChoice('smoking', '흡연')).toBe('yes');
    expect(decodeChoice('smoking', 'no')).toBe('비흡연');
  });

  it('모든 선택지는 코드로 갔다가 같은 라벨로 돌아온다', () => {
    for (const key of Object.keys(PROFILE_ITEMS) as ProfileItemKey[]) {
      for (const option of PROFILE_ITEMS[key].options ?? []) {
        expect(decodeChoice(key, encodeChoice(key, option.label)!)).toBe(option.label);
      }
    }
  });

  it('옛 라벨은 바뀐 라벨의 코드로 간다', () => {
    expect(encodeChoice('relationship_pace', '사람에 따라 달라요')).toBe(encodeChoice('relationship_pace', '만나는 사람에 따라 달라요'));
    expect(encodeChoice('marriage', '결혼 경험 없음')).toBe(encodeChoice('marriage', '미혼'));
    for (const label of previousDrinkingOptions) expect(encodeChoice('drinking', label)).not.toBeNull();
  });

  it('모르는 라벨과 모르는 코드는 null', () => {
    expect(encodeChoice('smoking', '몰라')).toBeNull();
    expect(decodeChoice('smoking', 'maybe')).toBeNull();
    expect(encodeChoice('company', '프롤로그')).toBeNull();
  });

  it('분류', () => {
    expect(PROFILE_ITEMS.religion.kind).toBe('sensitive');
    expect(PROFILE_ITEMS.political_view.kind).toBe('sensitive');
    expect(PROFILE_ITEMS.email.kind).toBe('private');
    expect(PROFILE_ITEMS.income_band.kind).toBe('optional');
    expect(PROFILE_ITEMS.marriage_intent.kind).toBe('practical');
    expect(PROFILE_ITEMS.income.kind).toBe('condition');
  });

  it('목록에 없는 키는 거른다', () => {
    expect(isProfileItemKey('smoking')).toBe(true);
    expect(isProfileItemKey('password')).toBe(false);
  });
});
