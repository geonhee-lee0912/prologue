/**
 * 공개된 소개 프로필 — 기본 정보, 허락한 이야기, 받은 편지를 다시 읽는 자리.
 * 인터뷰 원문과 넘긴 이유는 담지 않는다 (하드룰 2).
 */
import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import type { LetterProfile } from '../domain/types';
import { SPACE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import { LetterProfileOpening } from './LetterProfileOpening';
import { GalpiProfileStory } from './GalpiProfileStory';
import type { ReceivedIntroPostcard } from './IntroPostcard';

export function LetterView({
  profile,
  firstLetter,
  footer,
  showPhoto = true,
}: {
  profile: LetterProfile;
  firstLetter?: ReceivedIntroPostcard;
  footer?: ReactNode;
  /** 끝난 연결의 첫 장에는 사진이 남지 않는다 (앱 IA 6장) */
  showPhoto?: boolean;
}) {
  const t = useTheme();
  const story = <GalpiProfileStory profile={profile} firstLetter={firstLetter} />;
  return (
    <View style={[styles.paper, { backgroundColor: t.bg }]}>
      {/* 상대가 고른 순서 — 맞는 이유와 이야기를 사진보다 먼저 (컨셉 v2 3.5 ②) */}
      {profile.leadWithStory && story}
      <LetterProfileOpening profile={profile} showPhoto={showPhoto} />
      {!profile.leadWithStory && story}
      {footer}
    </View>
  );
}

const styles = StyleSheet.create({
  paper: { gap: SPACE.m },
});
