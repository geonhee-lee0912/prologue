import { useFonts } from 'expo-font';
import { Stack, useRootNavigationState, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { AppState as NativeAppState, Platform } from 'react-native';
import { SafeAreaInsetsContext, useSafeAreaInsets } from 'react-native-safe-area-context';
import { FONT_FILES } from '../assets/fonts';
import { useAppStore } from '../state/app-store';
import { paidUntil } from '../domain/shop';
import { loadChatTheme } from '../state/chat-theme';
import { installScrollIndicators } from '../theme/scroll-indicators';
import { useIntroductionDelivery } from '../mock/use-introduction-delivery';
import { useLetterNotificationRoute } from '../lib/use-letter-notification-route';
import { startGalpiReadPersistence } from '../lib/galpi-home';
import { startRoomReadPersistence } from '../lib/room-reads';
import { OverlayHost } from '../components/ds';

export default function RootLayout() {
  // 갈피 대화방 시안은 화면이 열리기 전에 놓는다 — 열린 뒤에 바꾸면 대화 끝으로 내려가지 않는다
  useState(() => {
    if (!__DEV__ || Platform.OS !== 'web' || window.name !== 'prologue-device-frame') return;
    const { galpiChatPreview, isGalpiChatPreview } = require('../mock/galpi-chat-preview') as typeof import('../mock/galpi-chat-preview');
    const preview = new URLSearchParams(window.location.search).get('preview');
    if (isGalpiChatPreview(preview)) useAppStore.setState(galpiChatPreview(preview, new Date()));
  });
  useIntroductionDelivery();
  const [fontsLoaded] = useFonts(FONT_FILES);
  const router = useRouter();
  const rootKey = useRootNavigationState()?.key;
  const introductionPreview = useRef<{ preview: string; letterId?: string } | null>(null);
  useLetterNotificationRoute(fontsLoaded);
  const insets = useSafeAreaInsets();
  const beginSession = useAppStore((s) => s.beginSession);
  const membership = useAppStore(s => s.shopLedger.membership);
  useEffect(() => {
    if (!membership || membership.grace) return;
    let timer: ReturnType<typeof setTimeout>;
    const refresh = () => {
      clearTimeout(timer);
      const remaining = +paidUntil(membership) - Date.now();
      if (remaining > 0) timer = setTimeout(refresh, Math.min(remaining, 2_000_000_000));
      else useAppStore.getState().refreshShopAccess();
    };
    refresh();
    const foreground = NativeAppState.addEventListener('change', status => { if (status === 'active') refresh(); });
    return () => { clearTimeout(timer); foreground.remove(); };
  }, [membership]);
  useEffect(installScrollIndicators, []);
  // 갈피 대화를 어디까지 읽었는지 기기에 남긴다 — 홈의 안 읽은 개수가 앱을 다시 켜도 이어진다
  useEffect(startGalpiReadPersistence, []);
  // 사람 대화도 — 대화 목록·친구 탭의 안 읽은 표시가 앱을 다시 켜도 이어진다
  useEffect(startRoomReadPersistence, []);

  useEffect(() => {
    const params = __DEV__ && Platform.OS === 'web' ? new URLSearchParams(window.location.search) : null;
    const connectedHome = params?.get('preview') === 'mutual-accept-home' && window.location.pathname === '/friends';
    const firstLetterChat = connectedHome || (params?.get('preview') === 'chat-letter' && ['/galpi/chat', '/letter/L-one'].includes(window.location.pathname));
    loadChatTheme(params?.get('previewPalette'));
    if (params && (window.name === 'prologue-device-frame' || firstLetterChat || ['home-after-greeting', 'meeting-area-check', 'first-intro-ready'].includes(params.get('preview') ?? ''))) {
      const preview = params.get('preview');
      const store = useAppStore.getState();
      const { storyPreview } = require('../mock/story-preview') as typeof import('../mock/story-preview');
      const storyMemories = storyPreview(preview);
      if (storyMemories) store.setGalpiMemories(storyMemories);
      if (preview === 'profile-photos') {
        const { photoDisclosurePreviewProfile } = require('../mock/saved-profile-preview') as typeof import('../mock/saved-profile-preview');
        store.saveSignupProfile(photoDisclosurePreviewProfile());
      }
      if (window.name === 'prologue-device-frame' && (preview === 'taste-corrected' || preview === 'taste-usual' || preview === 'mutual-waiting')) {
        const { loadNextTastePreview } = require('../mock/next-taste-preview') as typeof import('../mock/next-taste-preview');
        const pool = preview === 'mutual-waiting' ? 'oneSided' : undefined;
        introductionPreview.current = { preview, letterId: loadNextTastePreview(preview !== 'taste-usual', pool) };
      }
      if (preview === 'letter-alert-open' || preview === 'letter-alert-closed') {
        const { letterAlertPreview } = require('../mock/letter-alert-preview') as typeof import('../mock/letter-alert-preview');
        useAppStore.setState(letterAlertPreview(new Date()));
      }
      if (preview === 'shop-pending' || preview === 'shop-grace') {
        const { shopPreview } = require('../mock/shop-preview') as typeof import('../mock/shop-preview');
        useAppStore.setState(shopPreview(preview, new Date()));
      }
      if (preview === 'first-reply-failed') {
        store.loadScenario('firstRun');
        store.startFirstRun();
        store.sendToGalpi('산책하면서 하루를 마무리하는 게 좋아요.', { offline: true });
      }
      if (preview === 'trial-ended') {
        store.loadScenario('trialEnded');
      }
      if (preview === 'my-daily-answer') {
        store.saveQuestionAnswer('meet-again', '헤어지고 나서도 같이 걷던 길이 자꾸 생각났을 때요.', 'post');
      }
      const openReportExample = window.location.pathname === '/report' && params.get('previewRoom') === 'preview-connection-1'
        && !store.connections.some(room => room.id === params.get('previewRoom'));
      if (preview === 'partner-ended' || openReportExample) {
        const { partnerEndedPreview } = require('../mock/scenarios') as typeof import('../mock/scenarios');
        useAppStore.setState(partnerEndedPreview(new Date()));
      }
      if (preview === 'followup-met' || preview === 'followup-postponed' || preview === 'followup-venue' || preview === 'followup-missed') {
        store.loadScenario('meetingAndLetter');
        store.openGalpiChat();
        store.sendToGalpi(preview === 'followup-postponed' ? '다음 주로 미뤘어요' : preview === 'followup-missed' ? '만나지 못했어요' : '만났어요');
      }
      if (preview === 'meeting-received' || preview === 'meeting-confirmed') {
        const { receivedMeetingPreview } = require('../mock/scenarios') as typeof import('../mock/scenarios');
        const state = receivedMeetingPreview(new Date());
        useAppStore.setState(state);
        if (preview === 'meeting-confirmed') store.acceptMeeting(state.connections[0].id, 'weekend-walk');
      }
      if (preview === 'venue-received' || preview === 'venue-confirmed') {
        const { receivedPlacePreview } = require('../mock/scenarios') as typeof import('../mock/scenarios');
        const state = receivedPlacePreview(new Date());
        useAppStore.setState(state);
        if (preview === 'venue-confirmed') store.acceptMeeting(state.connections[0].id, 'weekend-walk');
      }
      if (preview === 'venue-change' || preview === 'venue-changed' || preview === 'venue-cancelled') {
        const { placeChangePreview, showMeetingToRecipient } = require('../mock/scenarios') as typeof import('../mock/scenarios');
        const now = new Date();
        const state = placeChangePreview(now, preview !== 'venue-change');
        useAppStore.setState(state);
        if (preview === 'venue-cancelled') {
          const meeting = state.meetings[0];
          if (meeting?.proposalId) {
            store.cancelMeeting(meeting.connectionId, meeting.proposalId);
            useAppStore.setState(showMeetingToRecipient(useAppStore.getState(), now));
          }
        }
      }
      if (preview === 'first-reply') {
        const { firstLetterReplyPreview } = require('../mock/scenarios') as typeof import('../mock/scenarios');
        store.loadScenario('letterOne');
        useAppStore.setState(firstLetterReplyPreview(new Date()));
      }
      if (preview === 'venue-send' || preview === 'venue-recommendations' || preview === 'connection-ended') {
        const { firstReplyPreview } = require('../mock/scenarios') as typeof import('../mock/scenarios');
        const { previewProfilePhotos } = require('../mock/saved-profile-preview') as typeof import('../mock/saved-profile-preview');
        const state = firstReplyPreview(new Date(), previewProfilePhotos());
        useAppStore.setState({ ...state, venueReviewPreview: true, previewVenueReviews: {} });
        if (preview === 'connection-ended') store.endConnection(state.connections[0].id);
      }
      if (preview === 'connected-first-page' || preview === 'partner-first-page') {
        const { firstPagePreview } = require('../mock/scenarios') as typeof import('../mock/scenarios');
        useAppStore.setState(firstPagePreview(preview === 'partner-first-page' ? '도윤' : '지은', new Date()));
      }
      const sharedLetter = preview === 'shared-letter' || preview === 'letter-waiting';
      const withLetter = preview === 'letter-and-chat' || sharedLetter;
      if (withLetter) store.loadScenario('meetingAndLetter');
      if (sharedLetter) {
        store.allowProfileSharing('L-next');
        store.simulateOtherSharing('L-next');
        if (preview === 'letter-waiting') store.answerLetter('L-next', 'accept', { ticketId: 'sample-regular' });
      }
      const chatRows = preview === 'chat-rows' || (preview === 'chat-letter' && !firstLetterChat) || preview === 'chat-choice';
      if (firstLetterChat) {
        store.loadScenario('letterOne');
        const stage = params.get('stage');
        if (connectedHome || stage === 'sharing-waiting' || stage === 'profile-open') store.allowProfileSharing('L-one');
        if (connectedHome || stage === 'profile-open') store.simulateOtherSharing('L-one');
        if (connectedHome) {
          store.answerLetter('L-one', 'accept', { ticketId: 'sample-regular' });
          store.markGalpiRead();
          store.simulateMutualAccept('L-one');
        }
      }
      if (preview === 'meeting-area-check') store.loadScenario('meetingAreaCheck');
      if (preview === 'first-intro-ready') store.loadScenario('firstIntroReady');
      const firstHome = preview === 'saved-profile' || preview === 'home-after-greeting' || preview === 'meeting-area-check' || preview === 'first-intro-ready' || preview === 'first-reply' || firstLetterChat || chatRows;
      if ((firstHome || withLetter || preview === 'partner-ended') && !useAppStore.getState().signupProfile) {
        const { savedProfilePreview } = require('../mock/saved-profile-preview') as typeof import('../mock/saved-profile-preview');
        if (firstHome) useAppStore.setState({ userName: '서준', localIntroductionViewer: 'c' });
        store.saveSignupProfile(savedProfilePreview(firstHome));
      }
      if (preview === 'home-after-greeting') {
        useAppStore.setState({ galpiAnnouncements: [
          { id: 'news-question', message: '소식에서 마음에 드는 질문에 한 줄로 답해 보세요. 다른 사람들의 답변도 익명으로 읽을 수 있어요. 내 답변은 언제든 수정하거나 삭제할 수 있어요.' },
        ] });
        if (!useAppStore.getState().galpiMessages.some(message => message.from === 'me')) {
          store.openGalpiChat();
          store.sendToGalpi('퇴근하고 나면 동네를 걸어요.');
          if (window.location.pathname === '/galpi/chat') {
            // 대화방 미리보기에서는 짧은 답과 여러 줄짜리 답을 섞어 스크롤을 살펴본다.
            for (const reply of [
              '걸을 때는 발걸음에만 신경 써도 돼서 좋아요. 집에 갈 때 일부러 한 정거장 먼저 내리기도 해요.',
              '토요일엔 느지막이 나가서 동네 책방에 들러요. 꼭 책을 사지는 않고요.',
              '지난주에는 책방 고양이가 제 가방에 쏙 들어갔어요. 한참을 같이 앉아 있었어요 ㅎㅎ',
              '친구들은 제가 이야기를 잘 들어준대요.',
              '작은 문구점에서 일해요. 손님이 찾던 펜을 같이 찾아드리는 게 재밌어요.',
              '며칠 전에 어떤 분이 저번에 골라 간 펜으로 엽서를 써 오셨어요. 지금도 계산대 옆에 붙여 놨어요.',
            ]) {
              store.sendToGalpi(reply);
            }
            if (['denim-ivory-white', 'denim-ivory-night'].includes(params.get('palette') ?? '')) {
              const at = new Date().toISOString();
              useAppStore.setState(s => ({ galpiMessages: [...s.galpiMessages,
                { id: 'preview-bubble-me-1', kind: 'text', from: 'me', text: '그 엽서, 아직도 가끔 꺼내 봐요.', at },
                { id: 'preview-bubble-me-2', kind: 'text', from: 'me', text: '손글씨가 참 예쁘거든요.', at },
                { id: 'preview-bubble-galpi-1', kind: 'text', from: 'galpi', text: '그 펜으로 쓴 첫 편지를 받으셨네요.', at },
                { id: 'preview-bubble-galpi-2', kind: 'text', from: 'galpi', text: '어떤 말이 제일 기억에 남아요?', at },
              ] }));
            }
          }
          store.markGalpiRead();
        }
      }
      if (chatRows) {
        const { chatRowsPreview, SCENARIOS } = require('../mock/scenarios') as typeof import('../mock/scenarios');
        const now = new Date();
        const rows = chatRowsPreview(now);
        if (preview !== 'chat-rows') {
          const example = SCENARIOS.letterOne(now);
          const letter = example.letters.find(l => l.id === 'L-one')!;
          rows.letters.push({ ...letter, openedByMe: preview === 'chat-choice' });
          const at = now.toISOString();
          useAppStore.setState({ galpiMessages: [{ id: 'home-letter', kind: 'letter', from: 'galpi', at, letterId: letter.id }],
            galpiLastReadAt: preview === 'chat-choice' ? at : null });
        }
        useAppStore.setState(rows);
      }
    }
    beginSession();
  }, [beginSession]);

  useEffect(() => {
    if (!fontsLoaded || !rootKey || !introductionPreview.current) return;
    const { preview, letterId } = introductionPreview.current;
    introductionPreview.current = null;
    if (letterId) {
      if (window.location.pathname !== '/letter/' + encodeURIComponent(letterId)) {
        router.replace({ pathname: '/letter/[id]', params: { id: letterId, preview } });
      }
    } else if (window.location.pathname !== '/galpi/chat') {
      router.replace({ pathname: '/galpi/chat', params: { preview } });
    }
  }, [fontsLoaded, rootKey, router]);

  if (!fontsLoaded) return null;

  const screens = (
    <>
      <StatusBar style="dark" />
      <Stack screenOptions={{ headerShown: false }}>
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="galpi/chat" />
        <Stack.Screen name="letter/[id]" />
        <Stack.Screen name="light-intro" options={{ presentation: 'modal' }} />
        <Stack.Screen name="galpi/room" options={{ presentation: 'modal' }} />
        <Stack.Screen name="me/profile" options={{ presentation: 'modal' }} />
        <Stack.Screen name="me/letter-preview" options={{ presentation: 'modal' }} />
        <Stack.Screen name="chat/[id]" />
      </Stack>
      <OverlayHost />
    </>
  );

  // The local preview draws its camera outside the iframe, so the browser reports no inset.
  if (__DEV__ && Platform.OS === 'web' && typeof window !== 'undefined' && window.name === 'prologue-device-frame') {
    // Camera bottom (26 + 32) minus the frame bezel (14), in unscaled frame pixels.
    const frameInsets = { ...insets, top: Math.max(insets.top, 44), bottom: Math.max(insets.bottom, 12) };
    return <SafeAreaInsetsContext.Provider value={frameInsets}>{screens}</SafeAreaInsetsContext.Provider>;
  }
  return screens;
}
