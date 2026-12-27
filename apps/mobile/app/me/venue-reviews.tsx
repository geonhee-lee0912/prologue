import { useFocusEffect, useRouter } from 'expo-router';
import { useCallback } from 'react';
import { StyleSheet, View } from 'react-native';
import { Text } from '../../components/AppText';
import { MeetingVenueReview } from '../../components/MeetingVenueReview';
import { SettingsPage } from '../../components/SettingsList';
import { Result } from '../../components/ds';
import { canReviewVenue, hasServerVisit, reviewKey } from '../../domain/venue-reviews';
import { refreshServerRooms } from '../../lib/rooms-sync';
import { refreshVenueVisits } from '../../lib/venue-visits';
import { useAppStore } from '../../state/app-store';
import { COLORS, GUTTER, SPACE, TYPE } from '../../theme/tokens';

export default function MyVenueReviews() {
  const router = useRouter();
  const meetings = useAppStore(s => s.meetings);
  const preview = useAppStore(s => s.venueReviewPreview);
  // 서버 계정은 만남 기록이 대화방에 실려 온다 — 열 때 받아 둔다. 목록에 없는 대화방(나감·차단)의 만남은 후기 자리로 (리뷰 12-21)
  useFocusEffect(useCallback(() => { void refreshServerRooms(); void refreshVenueVisits(); }, []));
  const visits = meetings.filter(m => canReviewVenue(m, new Date()) && (hasServerVisit(m) || (__DEV__ && preview)))
    .sort((a, b) => Date.parse(b.date) - Date.parse(a.date));
  return <SettingsPage title="내 장소 후기" back={() => router.canGoBack() ? router.back() : router.replace('/settings')}>
    <View style={styles.body}>
      {visits.length ? <>
        <Text style={styles.copy}>방문한 장소의 후기를 쓰거나 추천에 보탤 항목을 바꿀 수 있어요.</Text>
        {visits.map(meeting => <View key={reviewKey(meeting)}><Text style={styles.date}>
          {new Date(meeting.date).toLocaleDateString('ko-KR', { year: 'numeric', month: 'long', day: 'numeric' })}</Text>
          <MeetingVenueReview meeting={meeting} /></View>)}
      </> : <Result icon="location-outline" title="아직 후기를 남길 장소가 없어요" description="약속 후 갈피에게 만났다고 알려주면 이곳에서 장소 후기를 남길 수 있어요." />}
    </View>
  </SettingsPage>;
}

const styles = StyleSheet.create({
  body: { paddingHorizontal: GUTTER.screen, paddingVertical: SPACE.l, gap: SPACE.m }, date: { ...TYPE.caption, color: COLORS.sub, paddingBottom: SPACE.xs },
  copy: { ...TYPE.supporting, color: COLORS.sub },
});
