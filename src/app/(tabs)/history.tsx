import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Card, Chip, Empty, Row, Stars, Title } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { deleteVisit, rateVisit, setFavorite } from '@/lib/api';
import { cuisineLabel, priceLabel } from '@/lib/cuisines';
import { historyToRestaurant, reliablePlaces } from '@/lib/picker';
import { remember } from '@/lib/place-cache';
import { useData } from '@/providers/data';

type View_ = 'places' | 'visits' | 'reliable' | 'favorites';

export default function History() {
  const t = useTheme();
  const d = useData();
  const [view, setView] = useState<View_>('places');
  const [refreshing, setRefreshing] = useState(false);

  const places = useMemo(() => {
    const base = view === 'reliable' ? reliablePlaces(d.history) : view === 'favorites' ? d.history.filter((h) => h.favorite) : d.history;
    return [...base].sort((a, b) => b.lastVisited.localeCompare(a.lastVisited));
  }, [d.history, view]);

  async function refresh() {
    setRefreshing(true);
    await d.refreshHistory().catch(() => {});
    setRefreshing(false);
  }

  function open(placeId: string) {
    const h = d.history.find((x) => x.place_id === placeId);
    if (h) remember(historyToRestaurant(h));
    router.push({ pathname: '/place/[id]', params: { id: placeId } });
  }

  return (
    <SafeAreaView edges={['top', 'left', 'right']} style={{ flex: 1, backgroundColor: t.background }}>
      <ScrollView
        contentContainerStyle={{ padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.accent} />}>
        <Title sub={`${d.history.length} places · ${d.visits.length} visits`}>History</Title>
        <Row wrap gap={6}>
          <Chip label="Places" selected={view === 'places'} onPress={() => setView('places')} />
          <Chip label="Every visit" selected={view === 'visits'} onPress={() => setView('visits')} />
          <Chip label="Old reliables" icon="shield-checkmark" selected={view === 'reliable'} onPress={() => setView('reliable')} />
          <Chip label="Favorites" icon="heart" selected={view === 'favorites'} onPress={() => setView('favorites')} />
        </Row>

        {!d.visits.length ? (
          <Empty icon="time-outline" title="No visits yet" body="Tap “Let’s go” on a pick or “Log visit” on any place." />
        ) : view === 'visits' ? (
          d.visits.map((v) => (
            <Card key={v.id} onPress={() => open(v.place_id)}>
              <Row>
                <View style={{ flex: 1 }}>
                  <ThemedText type="smallBold">{v.name}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {new Date(v.visited_at).toLocaleDateString()} · {cuisineLabel(v.cuisine)}
                  </ThemedText>
                </View>
                <Pressable
                  hitSlop={8}
                  accessibilityLabel="Delete visit"
                  onPress={() =>
                    Alert.alert('Delete visit?', v.name, [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Delete', style: 'destructive', onPress: () => deleteVisit(v.id).then(d.refreshHistory) },
                    ])
                  }>
                  <Ionicons name="trash-outline" size={18} color={t.textSecondary} />
                </Pressable>
              </Row>
              <Stars value={v.rating} onChange={(n) => rateVisit(v.id, n).then(d.refreshHistory)} />
            </Card>
          ))
        ) : places.length ? (
          places.map((h) => (
            <Card key={h.place_id} onPress={() => open(h.place_id)}>
              <Row>
                <View style={{ flex: 1 }}>
                  <ThemedText type="smallBold" style={{ fontSize: 16 }}>
                    {h.name}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {[cuisineLabel(h.cuisine), priceLabel(h.price_level), `been ${h.count}×`, `last ${new Date(h.lastVisited).toLocaleDateString()}`]
                      .filter(Boolean)
                      .join(' · ')}
                  </ThemedText>
                </View>
                <Pressable
                  hitSlop={8}
                  accessibilityLabel="Favorite"
                  onPress={() => setFavorite(h.place_id, !h.favorite).then(d.refreshHistory)}>
                  <Ionicons name={h.favorite ? 'heart' : 'heart-outline'} size={22} color={t.accent} />
                </Pressable>
              </Row>
              {h.avgRating ? <Stars value={Math.round(h.avgRating)} size={16} /> : null}
            </Card>
          ))
        ) : (
          <Empty
            icon={view === 'favorites' ? 'heart-outline' : 'shield-outline'}
            title={view === 'favorites' ? 'No favorites yet' : 'No old reliables yet'}
            body={view === 'favorites' ? 'Tap the heart on a place.' : 'Rate visits 4★+, favorite a place, or go twice.'}
          />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}
