import { Ionicons } from '@expo/vector-icons';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { Text } from './AppText';
import { MeetingPlace } from './MeetingPlace';
import { Button } from './ui';
import { declineMeetingText } from '../domain/actions';
import { COLORS, TYPE } from '../theme/tokens';
import { useTheme } from '../theme/use-theme';
import type { PersonMessage } from '../domain/types';

export const meetingDate = new Intl.DateTimeFormat('ko-KR', { month: 'long', day: 'numeric', weekday: 'short' });
export const meetingTime = new Intl.DateTimeFormat('ko-KR', { hour: 'numeric', minute: '2-digit' });

type CardProps = {
  proposal: NonNullable<PersonMessage['meetingProposal']>;
  style: StyleProp<ViewStyle>;
  onAccept?: () => void;
  onChange?: () => void;
  onDecline?: () => void;
  onDetails?: () => void;
};

export function ProposalCard({ proposal, style, onAccept, onChange, onDecline, onDetails }: CardProps) {
  const t = useTheme();
  const when = new Date(proposal.when);
  let label = proposal.replyTo ? '변경 제안' : '약속 제안';
  if (proposal.status === 'confirmed') label = '약속 확정';
  if (proposal.status === 'replaced') label = '이전 제안';
  if (proposal.status === 'cancelled') label = '약속 취소됨';
  if (proposal.status === 'declined') label = '미룬 제안';
  return <View style={[{ gap: 8, padding: 16, backgroundColor: COLORS.bg }, style]}>
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Ionicons name="calendar-outline" size={16} color={t.mark} />
      <Text style={[TYPE.action, { color: t.mark }]}>{label}</Text>
    </View>
    <Text style={[TYPE.label, { color: t.ink }]}>{meetingDate.format(when)} · {meetingTime.format(when)}</Text>
    <MeetingPlace place={proposal.place} address={proposal.address} appearance="card" />
    {onDetails && <Button label="약속 보기" onPress={onDetails} variant="secondary" />}
    {onChange && <View style={{ gap: 6, paddingVertical: 3 }}>
      {onAccept && <Button compact label="이대로 만나요" onPress={onAccept} />}
      <Button compact label={onAccept ? '변경 제안' : '제안 수정'} variant="secondary" onPress={onChange} />
      {onDecline && <Pressable accessibilityRole="button" onPress={onDecline} style={{ minHeight: 40, alignItems: 'center', justifyContent: 'center' }}>
        <Text style={[TYPE.supporting, { color: t.sub }]}>{declineMeetingText(proposal)}</Text>
      </Pressable>}
    </View>}
  </View>;
}
