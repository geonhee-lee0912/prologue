import { useLocalSearchParams, useRouter } from 'expo-router';
import { Platform } from 'react-native';
import { letterNotificationTarget } from '../../domain/letter-notification';
import { Text } from '../../components/AppText';
import { PreferenceRow, SettingsPage, SettingsGroup, SettingsRow } from '../../components/SettingsList';
import { useLetterAlerts } from '../../lib/use-letter-alerts';
import { useAppStore } from '../../state/app-store';
import { COLORS, GUTTER, TYPE } from '../../theme/tokens';

export default function NotificationsScreen() {
  const router = useRouter();
  const { preview } = useLocalSearchParams<{ preview?: string }>();
  const demo = __DEV__ && Platform.OS === 'web' && typeof window !== 'undefined' && window.name === 'prologue-device-frame'
    && (preview === 'letter-alert-open' || preview === 'letter-alert-closed');
  const alerts = useLetterAlerts();
  const consent = useAppStore(s => s.advertisingPushConsent);
  const setConsent = useAppStore(s => s.setAdvertisingPushConsent);
  const peopleAlerts = useAppStore(s => s.settings.peopleAlerts !== false);
  const setSetting = useAppStore(s => s.setSetting);
  return <SettingsPage title="알림 설정" back={() => router.canGoBack() ? router.back() : router.replace('/settings')}>
    <SettingsGroup title="소개">
      <PreferenceRow title="새 편지 알림" value={alerts.enabled} disabled={alerts.busy}
        hint="갈피가 새 소개 편지를 보내면 도착 소식을 받아요." onChange={alerts.toggle} />
      {alerts.permission === 'settings' && <SettingsRow label="기기에서 알림 허용하기" onPress={() => void alerts.toggle(true)} />}
      {alerts.failed && <Text accessibilityRole="alert" style={[TYPE.supporting, { color: COLORS.danger, paddingHorizontal: GUTTER.screen }]}>알림 설정을 확인하지 못했어요. 다시 시도해 주세요.</Text>}
    </SettingsGroup>
    <SettingsGroup title="대화">
      <PreferenceRow title="대화와 약속 알림" value={peopleAlerts} onChange={value => setSetting('peopleAlerts', value)}
        hint="연결된 분이 보낸 메시지와 약속 확정·변경 소식을 받아요." />
    </SettingsGroup>
    <SettingsGroup title="이벤트와 혜택">
      <PreferenceRow title="광고성 메시지 수신 동의" hint="이벤트와 혜택 소식을 앱 푸시로 받아요." value={consent} onChange={setConsent} />
      <SettingsRow label="수신 동의 내용 보기" onPress={() => router.push('/signup-documents/advertising')} />
    </SettingsGroup>
    {demo && <SettingsGroup title="개발 미리보기">
      <SettingsRow icon="mail-outline" label="편지 도착 알림 눌러보기" detail={preview === 'letter-alert-closed' ? '기한이 지난 편지' : '새 편지'}
        onPress={() => {
          const { previewRecipient } = require('../../mock/letter-alert-preview') as typeof import('../../mock/letter-alert-preview');
          const target = letterNotificationTarget(useAppStore.getState(), previewRecipient,
            { kind: 'intro-letter', letterId: preview === 'letter-alert-closed' ? 'L-one' : 'next-a' });
          if (target) router.navigate(target);
        }} />
    </SettingsGroup>}
  </SettingsPage>;
}
