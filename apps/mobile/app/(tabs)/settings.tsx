import { useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { DevPanel } from '../../components/DevPanel';
import { Photo } from '../../components/Photo';
import { PreferenceRow, SettingsGroup, SettingsPage, SettingsRow } from '../../components/SettingsList';
import { Text } from '../../components/AppText';
import { ListRow, SectionBand, confirm } from '../../components/ds';
import { signOut } from '../../lib/account-session';
import { useAppStore } from '../../state/app-store';
import { useNoShowView } from '../../state/use-standing';
import { COLORS, GUTTER, TYPE } from '../../theme/tokens';

export default function SettingsTab() {
  const router = useRouter();
  const name = useAppStore(s => s.userName);
  const profile = useAppStore(s => s.signupProfile);
  const paused = useAppStore(s => s.settings.pauseLetters);
  const noShow = useNoShowView().kind;
  const member = useAppStore(s => s.galpiChatAccess === 'member');
  const verifiedCount = useAppStore(s => Object.values(s.conditions).filter(c => c?.verified).length);
  const newsToGalpi = useAppStore(s => s.settings.newsToGalpi !== false);
  const setSetting = useAppStore(s => s.setSetting);
  const [showScenarios, setShowScenarios] = useState(false);
  const logout = async () => {
    await signOut();
    // 이 기기에 남은 내 프로필을 다음 계정이 보지 않게 비운다
    useAppStore.getState().resetAccountData();
    router.replace('/a01-splash');
  };
  const askLogout = async () => {
    const ok = await confirm({ title: '이 기기에서 로그아웃할까요?', message: '다시 로그인하면 소개와 대화가 그대로 있어요.', confirmLabel: '로그아웃' });
    if (ok) await logout();
  };
  return <SettingsPage title="설정" back={() => router.canGoBack() ? router.back() : router.replace('/friends')}>
    <ListRow onPress={() => router.push('/me/profile')} accessibilityLabel="내 프로필 보기" arrow dense
      left={<Photo uri={profile?.photos[0] ?? null} name={name} width={56} height={56} rounded={28} />}
      title={<Text style={[TYPE.heading, styles.ink]}>{name}</Text>} description="내 프로필" />
    <SettingsGroup title="나의 소개">
      <SettingsRow icon="options-outline" label="소개 기준과 쉬기" detail={paused ? '쉬는 중' : undefined}
        onPress={() => router.push('/me/introduction-settings')} />
      {noShow !== 'none' && <SettingsRow icon="information-circle-outline" label="만남에 관한 안내"
        detail={noShow === 'paused' ? '소개 멈춤' : noShow === 'reviewing' ? '읽는 중' : noShow === 'accepted' ? '확인했어요' : '확인 필요'} onPress={() => router.push('/me/no-show-notice')} />}
      <SettingsRow icon="id-card-outline" label="조건 정보" detail={verifiedCount ? `인증 ${verifiedCount}` : undefined}
        onPress={() => router.push('/me/conditions')} />
      <SettingsRow icon="mail-outline" label="내 편지 미리보기" onPress={() => router.push('/me/letter-preview')} />
      <SettingsRow icon="location-outline" label="내 장소 후기" onPress={() => router.push('/me/venue-reviews')} />
      <SettingsRow icon="sparkles-outline" label="가벼운 소개" onPress={() => router.push('/light-intro')} />
    </SettingsGroup>
    <SettingsGroup title="소식">
      <PreferenceRow title="소식에 쓴 답을 갈피도 읽어요" value={newsToGalpi} onChange={value => setSetting('newsToGalpi', value)}
        hint="갈피가 나를 더 알게 돼 다음 소개에 참고해요. 끄면 그때부터 쓰는 답은 갈피가 읽지 않아요." />
    </SettingsGroup>
    <SettingsGroup title="이용권">
      <SettingsRow icon="bookmark-outline" label="내 멤버십" detail={member ? '이용 중' : undefined} onPress={() => router.push('/shop/membership')} />
      <SettingsRow icon="ticket-outline" label="내 연결권" onPress={() => router.push('/shop/wallet')} />
    </SettingsGroup>
    <SettingsGroup title="알림과 안전">
      <SettingsRow icon="notifications-outline" label="알림 설정" onPress={() => router.push('/me/notifications')} />
      <SettingsRow icon="shield-checkmark-outline" label="차단·신고 관리" onPress={() => router.push('/my/safety')} />
    </SettingsGroup>
    <SettingsGroup title="도움과 계정">
      <SettingsRow icon="help-circle-outline" label="고객센터·약관" onPress={() => router.push('/my/help')} />
      <SettingsRow label="로그아웃" onPress={() => void askLogout()} />
      <SettingsRow label="회원 탈퇴" onPress={() => router.push(__DEV__ ? '/my/j07-withdraw?mode=preview' : '/my/j07-withdraw')} />
    </SettingsGroup>
    {__DEV__ && <View><SectionBand /><SettingsRow label="미리보기 시나리오" onPress={() => setShowScenarios(!showScenarios)} />
      {showScenarios && <View style={styles.dev}><DevPanel /></View>}</View>}
  </SettingsPage>;
}

const styles = StyleSheet.create({
  ink: { color: COLORS.ink },
  dev: { paddingHorizontal: GUTTER.screen },
});
