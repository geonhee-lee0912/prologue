import { Ionicons } from '@expo/vector-icons';
import { useEffect, useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { VENUE_FEEDBACK_TAGS, isVenueFeedbackTag, type VenueFeedbackTag, type VenueRecommendationSummary } from '@prologue/shared';
import { activeFeedbackCriteria } from '../domain/meeting-feedback';
import { previewVenueSummaries, recommendVenues } from '../domain/venue-reviews';
import { api } from '../lib/api';
import { authStorage } from '../lib/auth-storage';
import { meetingPlaces } from '../mock/meeting-places';
import { useAppStore } from '../state/app-store';
import { COLORS, RADIUS, SPACE, TYPE } from '../theme/tokens';
import { Text } from './AppText';

export type PickedMeetingPlace = typeof meetingPlaces[number];
export type VenuePreference = 'quiet' | 'roomy' | 'easy_access';

export function VenueSuggestions({ places, onSelect, searching }: {
  places: PickedMeetingPlace[];
  onSelect: (place: PickedMeetingPlace, matched: VenuePreference[]) => void;
  searching: boolean;
}) {
  const preview = useAppStore(s => s.venueReviewPreview);
  const reviews = useAppStore(s => s.previewVenueReviews);
  const meetings = useAppStore(s => s.meetings);
  const [liveSummaries, setLiveSummaries] = useState<VenueRecommendationSummary[]>([]);
  const demo = __DEV__ && preview;
  const summaries = useMemo(() => {
    if (!demo) return liveSummaries;
    const { exampleVenueContributions } = require('../mock/venue-feedback') as typeof import('../mock/venue-feedback');
    return previewVenueSummaries(meetingPlaces.map(p => p.venueId), [...exampleVenueContributions(), ...Object.values(reviews)]);
  }, [demo, liveSummaries, reviews]);
  useEffect(() => {
    if (demo) return;
    let active = true;
    const controller = new AbortController();
    async function load() {
      const token = await authStorage.getAccessToken();
      if (!token) return;
      const results = await Promise.allSettled(meetingPlaces.map(p => api.venueFeedbackSummary(token, p.venueId, controller.signal)));
      const summaries = results.flatMap(result => result.status === 'fulfilled' && result.value && Array.isArray(result.value.tags)
        && result.value.tags.every(isVenueFeedbackTag) ? [result.value] : []);
      if (active) setLiveSummaries(summaries);
    }
    void load().catch(() => { /* Search remains available if no verified summary can be read. */ });
    return () => { active = false; controller.abort(); };
  }, [demo]);
  const preferences = activeFeedbackCriteria({ meetings }, 'venue').map(item => item.criterion.key)
    .filter((key): key is VenuePreference => key === 'quiet' || key === 'roomy' || key === 'easy_access');
  const suggestions = recommendVenues(places, summaries, [...new Set(preferences)]);
  const remaining = places.filter(place => !suggestions.some(suggestion => suggestion.place.venueId === place.venueId));
  return <View style={{ gap: SPACE.l }}>
    {suggestions.length > 0 && <View style={styles.group}>
    <View style={styles.heading}><Ionicons name="chatbubbles" size={18} color={COLORS.ink} />
      <Text accessibilityRole="header" style={TYPE.label}>장소 후기로 고른 곳</Text></View>
    {demo && <Text style={styles.note}>예시 후기를 사용한 미리보기예요.</Text>}
    {suggestions.map(({ place, tags, matched }) => <Pressable accessibilityRole="button" key={place.venueId}
      accessibilityLabel={place.place + ' 추천 장소 선택'} style={styles.card}
      onPress={() => onSelect(place, preferences.filter(key => matched.includes(key)))}>
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={TYPE.label}>{place.place}</Text><Text style={styles.address}>{place.address}</Text>
        <Text style={styles.reason}>{tags.map((tag: VenueFeedbackTag) => VENUE_FEEDBACK_TAGS[tag]).join(' · ')}</Text>
      </View><Ionicons name="chevron-forward" size={17} color={COLORS.sub} />
    </Pressable>)}</View>}
    {/* 다른 장소도 위 추천과 같은 줄 모양 — 누를 수 있다는 게 보이게 (운영자 화면 검토 2026-12-11) */}
    {remaining.length > 0 && <View style={styles.group}>
      <Text accessibilityRole="header" style={TYPE.label}>{searching ? '검색 결과' : suggestions.length ? '다른 장소' : '전체 장소'}</Text>
      {remaining.map(place => <Pressable accessibilityRole="button" key={place.venueId}
        accessibilityLabel={place.place + ' 장소 선택'} onPress={() => onSelect(place, [])} style={styles.card}>
        <View style={{ flex: 1, gap: 3 }}>
          <Text style={TYPE.label}>{place.place}</Text><Text style={styles.address}>{place.address}</Text>
        </View><Ionicons name="chevron-forward" size={17} color={COLORS.sub} />
      </Pressable>)}
    </View>}
  </View>;
}

const styles = StyleSheet.create({
  group: { gap: SPACE.xs }, heading: { flexDirection: 'row', alignItems: 'center', gap: SPACE.s },
  note: { ...TYPE.caption, color: COLORS.sub }, card: { borderRadius: RADIUS.l,
    padding: SPACE.l, marginTop: SPACE.xs, flexDirection: 'row', gap: SPACE.s, alignItems: 'center', backgroundColor: COLORS.fill },
  address: { ...TYPE.notice, color: COLORS.sub }, reason: { ...TYPE.supporting, marginTop: SPACE.xs, color: COLORS.ink },
});
