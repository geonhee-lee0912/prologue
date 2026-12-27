import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import type { Meeting } from '../domain/types';
import { canReviewVenue, hasServerVisit, reviewKey } from '../domain/venue-reviews';
import { useAppStore } from '../state/app-store';
import { COLORS, TYPE, SPACE } from '../theme/tokens';
import { Text } from './AppText';

export function MeetingVenueReview({ meeting }: { meeting: Meeting }) {
  const router = useRouter();
  const key = reviewKey(meeting);
  const saved = useAppStore(s => key && s.previewVenueReviews[key]);
  const preview = useAppStore(s => s.venueReviewPreview);
  if (!key || !canReviewVenue(meeting, new Date()) || !(hasServerVisit(meeting) || (__DEV__ && preview))) return null;
  return <Pressable accessibilityRole="button" accessibilityLabel={saved ? '내 장소 후기 보기' : '장소 후기 남기기'}
    onPress={() => router.push({ pathname: '/me/venue-review/[id]', params: { id: key } })} style={styles.row}>
    <Ionicons name="location-outline" size={18} color={COLORS.sub} />
    <View style={styles.copy}><Text style={styles.name}>{meeting.place}</Text>
      <Text style={styles.action}>{saved ? '내 장소 후기 보기' : '장소 후기 남기기'}</Text></View>
    <Ionicons name="chevron-forward" size={15} color={COLORS.sub} />
  </Pressable>;
}

const styles = StyleSheet.create({
  row: { minHeight: 55, flexDirection: 'row', alignItems: 'center', gap: SPACE.s, paddingVertical: SPACE.s,
    borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: COLORS.line },
  copy: { flex: 1, gap: 2 }, name: { ...TYPE.supporting, color: COLORS.sub }, action: { ...TYPE.action, color: COLORS.ink },
});
