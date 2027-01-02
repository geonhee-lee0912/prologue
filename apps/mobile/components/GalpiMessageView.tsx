import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GALPI_EXPRESSIONS } from '../assets/galpi';
import { letterCardView, revealedProfile } from '../domain/letters';
import type { GalpiMessage, Letter } from '../domain/types';
import { TYPE, SPACE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import type { ChatColors } from '../theme/chat-colors';
import { Text } from './AppText';
import { GalpiAvatar } from './GalpiAvatar';
import { MeetingAreaCheck, ServerMeetingAreaCheck } from './MeetingAreaCheck';
import { MeetingFollowupCard } from './MeetingFollowupCard';
import { FirstIntroReadyCard } from './FirstIntroReadyCard';
import { SubscriptionOfferCard } from './SubscriptionOfferCard';
import { WaitingNoteCard } from './WaitingNoteCard';
import { PassHelpCard } from './PassHelpCard';
import { NewsQuestionCard } from './NewsQuestionCard';
import { useAppStore } from '../state/app-store';
import { ChatDateChip, chatBubbleShape, chatSurfaces } from './ChatRoomLayout';
import { FirstLetterCard, type LetterConcept } from './FirstLetterCard';

const clock = new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' });

function grouped(earlier: GalpiMessage | undefined, later: GalpiMessage | undefined, openLetter: boolean) {
  if (!earlier || !later || earlier.from !== later.from ||
    Math.floor(Date.parse(earlier.at) / 60000) !== Math.floor(Date.parse(later.at) / 60000)) return false;
  if (earlier.kind === 'letter') return openLetter && later.kind === 'text' && later.followsLetterId === earlier.letterId;
  return (earlier.kind === 'text' || earlier.kind === 'firstIntroReady') && (later.kind === 'text' || later.kind === 'firstIntroReady');
}

export function GalpiMessageView({
  message, maxBubbleWidth, colors, previous, next, letter, isFirstLetter, letterConcept, connectionEnded, now, onOpenLetter, onOpenLightIntro, onProfile, onAnswer,
}: {
  message: GalpiMessage;
  maxBubbleWidth: number;
  colors: ChatColors;
  previous?: GalpiMessage;
  next?: GalpiMessage;
  letter?: Letter;
  isFirstLetter: boolean;
  letterConcept?: LetterConcept;
  connectionEnded: boolean;
  now: Date;
  onOpenLetter: (letterId: string) => void;
  onOpenLightIntro: () => void;
  onProfile: () => void;
  /** 카드로 그린 서버의 질문에 답하기 — 나머지 버튼은 대화방이 그린다 */
  onAnswer: (key: string) => void;
}) {
  const t = useTheme();
  const mine = message.from === 'me';
  const answerPassHelp = useAppStore(s => s.answerPassHelp);
  // 서버의 갈피가 한 말이지만 앱의 카드로 그리는 것 (무시·노쇼·기다림 설계 9장)
  const serverCard = message.kind === 'text' && !mine && (message.quickReply?.type === 'pass_help' || message.quickReply?.type === 'waiting_note') ? message.quickReply : undefined;
  const letterView = letter && letterCardView(letter, now, connectionEnded);
  const openLetter = letterView?.kind === 'card';
  const start = !grouped(previous, message, openLetter);
  const end = !grouped(message, next, openLetter);
  const sentAt = new Date(message.at);
  const dateChip = <ChatDateChip at={message.at} previousAt={previous?.at} />;
  const isCard = !!serverCard || message.kind !== 'text' && message.kind !== 'emoticon';
  const shape = chatBubbleShape(mine, start);
  const cardSurface = [shape, { width: maxBubbleWidth, flexShrink: 0, backgroundColor: colors.incoming }];
  function bubbleLine(bubble: ReactNode, last = true, index = 0) {
    return (
      <View key={index} style={[styles.bubbleRow, isCard && styles.cardRow, mine && styles.myRow, index > 0 && chatSurfaces.messageContinuation]}>
        {bubble}
        {end && last && <Text style={[styles.time, { color: t.sub }]}>{clock.format(sentAt)}</Text>}
      </View>
    );
  }
  let content: ReactNode;

  switch (message.kind) {
    case 'text': {
      if (serverCard) {
        const key = serverCard.answeredKey;
        content = bubbleLine(serverCard.type === 'waiting_note' ? <WaitingNoteCard fromServer style={cardSurface} />
          : <PassHelpCard answer={key === 'yes' || key === 'no' ? key : undefined} onAnswer={onAnswer} style={cardSurface} />);
        break;
      }
      const paragraphs = mine ? [message.text] : message.text.split(/\n\s*\n/);
      content = paragraphs.map((text, i) => bubbleLine(
        <View style={[styles.bubble, { backgroundColor: mine ? colors.outgoing : colors.incoming, maxWidth: maxBubbleWidth },
          i === 0 ? shape : chatSurfaces.bubble]}>
          <Text style={[TYPE.body, { color: mine ? colors.outgoingText : colors.incomingText }]}>{text}</Text>
        </View>, i === paragraphs.length - 1, i
      ));
      // 서버의 갈피가 만날 지역을 물으면 말풍선 아래에 지역 확인 카드를 단다 (소개 준비 연결 설계)
      if (!mine && message.quickReply?.type === 'meeting_area') {
        content = <>{content}<View style={[styles.bubbleRow, styles.cardRow, chatSurfaces.messageContinuation]}>
          <ServerMeetingAreaCheck message={message} style={[chatSurfaces.bubble, { width: maxBubbleWidth, flexShrink: 0, backgroundColor: colors.incoming }]} />
        </View></>;
      }
      break;
    }
    case 'emoticon':
      content = bubbleLine(<Image source={GALPI_EXPRESSIONS[message.expression]} style={styles.emoticon} contentFit="contain" />);
      break;
    case 'meetingAreaCheck':
      content = bubbleLine(<MeetingAreaCheck message={message} style={cardSurface} />);
      break;
    case 'meetingFollowup':
      content = bubbleLine(<MeetingFollowupCard message={message} style={cardSurface} />);
      break;
    case 'firstIntroReady':
      content = bubbleLine(<FirstIntroReadyCard style={cardSurface} />);
      break;
    case 'profileShared': {
      if (!letter || !openLetter) return null;
      const profile = revealedProfile(letter);
      if (!profile) return null;
      const label = `${profile.name} 님 프로필 보기`;
      content = bubbleLine(
        <View style={[styles.profileNotice, cardSurface]}>
          <Text style={[TYPE.body, { color: colors.incomingText }]}>{profile.name} 님도 프로필 공개에 동의했어요. 이제 {profile.name} 님의 사진과 자기소개를 볼 수 있어요.</Text>
          <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => onOpenLetter(message.letterId)}
            style={({ pressed }) => [styles.profileLink, { borderColor: t.line, opacity: pressed ? 0.6 : 1 }]}>
            <Text style={[TYPE.action, styles.linkText, { color: colors.incomingText }]}>{label}</Text>
            <Ionicons name="chevron-forward" size={16} color={t.sub} />
          </Pressable>
        </View>
      );
      break;
    }
    case 'letter': {
      if (!letter || !letterView) return null;
      const view = letterView;
      if (view.kind === 'line') {
        return <>{dateChip}<Text style={[styles.system, { color: t.sub }]}>{view.text}</Text></>;
      }
      if (isFirstLetter && (letter.status === 'open' || letter.status === 'choosing' || letter.status === 'profileOpen')) {
        content = bubbleLine(
          <FirstLetterCard concept={letterConcept} style={cardSurface} profileOpen={letter.status === 'profileOpen'}
            onOpen={() => onOpenLetter(message.letterId)} />
        );
        break;
      }
      content = bubbleLine(
        <Pressable accessibilityRole="button" onPress={() => onOpenLetter(message.letterId)}
          style={[styles.letterCard, cardSurface]}>
          <View style={styles.letterHeading}>
            <Ionicons name="mail" size={18} color={t.mark} />
            <Text style={[TYPE.label, { color: t.ink }]}>갈피가 소개해요</Text>
            <Ionicons name="chevron-forward" size={16} color={t.sub} />
          </View>
          <Text style={[TYPE.supporting, { color: t.sub }]}>{view.text}</Text>
        </Pressable>
      );
      break;
    }
    case 'passHelp':
      content = bubbleLine(<PassHelpCard answer={message.answer} onAnswer={answer => answerPassHelp(message.id, answer)} style={cardSurface} />);
      break;
    case 'newsQuestion':
      content = bubbleLine(<NewsQuestionCard message={message} style={cardSurface} />);
      break;
    case 'waitingNote':
      content = bubbleLine(<WaitingNoteCard rewardUntil={message.rewardUntil} style={cardSurface} />);
      break;
    case 'subscriptionOffer':
      content = bubbleLine(<SubscriptionOfferCard message={message} style={cardSurface} />);
      break;
    case 'lightIntroInvite':
      content = bubbleLine(
        <Pressable accessibilityRole="button" onPress={onOpenLightIntro}
          style={[styles.invite, cardSurface]}>
          <Text style={[TYPE.action, { color: colors.incomingText }]}>가볍게 볼 분이 있어요 · 열기</Text>
        </Pressable>
      );
      break;
  }

  return (
    <>
      {dateChip}
      <View style={[styles.row, start ? chatSurfaces.messageGroupStart : chatSurfaces.messageContinuation]}>
        {!mine && <View style={styles.avatarSlot}>
          {start && <Pressable accessibilityRole="button" accessibilityLabel="갈피의 방 보기"
            hitSlop={4} onPress={onProfile}><GalpiAvatar size={36} /></Pressable>}
        </View>}
        <View style={[styles.column, mine && styles.myColumn]}>
          {!mine && start && <Text style={[TYPE.action, styles.sender, { color: t.ink }]}>갈피</Text>}
          {content}
        </View>
      </View>
    </>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: SPACE.s },
  avatarSlot: { width: 36, alignItems: 'flex-start' },
  column: { flex: 1, minWidth: 0, alignItems: 'flex-start' },
  sender: { marginBottom: SPACE.xs },
  myColumn: { alignItems: 'flex-end', paddingLeft: 40 },
  bubbleRow: { flexDirection: 'row', alignSelf: 'stretch', alignItems: 'flex-end', gap: SPACE.xs },
  cardRow: { flexWrap: 'wrap' },
  myRow: { flexDirection: 'row-reverse' },
  bubble: { flexShrink: 1, paddingHorizontal: SPACE.m, paddingVertical: SPACE.s },
  time: { ...TYPE.caption, paddingBottom: 1, flexShrink: 0 },
  system: { ...TYPE.caption, textAlign: 'center', paddingVertical: SPACE.s },
  emoticon: { width: 96, height: 96 },
  letterCard: { flexShrink: 1, padding: SPACE.l, gap: SPACE.s },
  profileNotice: { flexShrink: 1, paddingHorizontal: SPACE.m, paddingTop: SPACE.m },
  profileLink: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SPACE.s,
    minHeight: 44, marginTop: SPACE.s, borderTopWidth: StyleSheet.hairlineWidth },
  linkText: { flexShrink: 1 },
  letterHeading: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  invite: { flexShrink: 1, paddingVertical: SPACE.s, paddingHorizontal: SPACE.m },
});
