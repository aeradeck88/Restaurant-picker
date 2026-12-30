import Ionicons from '@expo/vector-icons/Ionicons';
import { router, Stack } from 'expo-router';
import { useMemo, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedText } from '@/components/themed-text';
import { Card, Chip, Empty, Row, Stars } from '@/components/ui';
import { activityLabel } from '@/lib/activities';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { deleteVisit, historyKind, kindOf, rateVisit, setFavorite } from '@/lib/api';
import type { Kind } from '@/lib/types';
import { cuisineLabel, priceLabel } from '@/lib/cuisines';
import { historyToRestaurant, reliablePlaces } from '@/lib/picker';
import { remember } from '@/lib/place-cache';
import { useData } from '@/providers/data';

type View_ = 'places' | 'visits' | 'reliable' | 'favorites';

export default function History() {
  const t = useTheme();
  const d = useData();
  const [view, setView] = useState<View_>('places');
  const [kind, setKind] = useState<Kind | 'all'>('all');
  const label = (c: string | null) => activityLabel(c) ?? cuisineLabel(c);
  const history = useMemo(() => (kind === 'all' ? d.history : d.history.filter((h) => historyKind(h) === kind)), [d.history, kind]);
  const visits = useMemo(
    () => (kind === 'all' ? d.visits : d.visits.filter((v) => (activityLabel(v.cuisine) ? 'fun' : kindOf(v.types ?? [], v.cuisine)) === kind)),
    [d.visits, kind],
  );
  const [refreshing, setRefreshing] = useState(false);

  const places = useMemo(() => {
    const base = view === 'reliable' ? reliablePlaces(history) : view === 'favorites' ? history.filter((h) => h.favorite) : history;
    return [...base].sort((a, b) => b.lastVisited.localeCompare(a.lastVisited));
  }, [history, view]);

  async function refresh() {
    setRefreshing(true);
    await d.refreshHistory().catch(() => {});
    setRefreshing(false);
  }

  function open(placeId: string) {
    const h = d.history.find((x) => x.place_id === placeId);
    if (h) remember(historyToRestaurant(h));
    router.push({ pathname: '/place/[id]', params: { id: placeId, ...(h ? { kind: historyKind(h) } : {}) } });
  }

  return (
    <SafeAreaView edges={['left', 'right']} style={{ flex: 1, backgroundColor: t.background }}>
      <Stack.Screen options={{ title: `History · ${d.history.length} places, ${d.visits.length} visits` }} />
      <ScrollView
        contentContainerStyle={{ padding: Spacing.three, gap: Spacing.three, paddingBottom: Spacing.six }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={t.accentInk} />}>
        <Row wrap gap={6}>
          <Chip label="All" selected={kind === 'all'} onPress={() => setKind('all')} />
          <Chip label="Food" icon="restaurant" selected={kind === 'food'} onPress={() => setKind('food')} />
          <Chip label="Fun" icon="sparkles" selected={kind === 'fun'} onPress={() => setKind('fun')} />
        </Row>
        <Row wrap gap={6}>
          <Chip label="Places" selected={view === 'places'} onPress={() => setView('places')} />
          <Chip label="Every visit" selected={view === 'visits'} onPress={() => setView('visits')} />
          <Chip label="Old reliables" icon="shield-checkmark" selected={view === 'reliable'} onPress={() => setView('reliable')} />
          <Chip label="Favorites" icon="heart" selected={view === 'favorites'} onPress={() => setView('favorites')} />
        </Row>

        {!visits.length ? (
          <Empty mo="sleeping" title="No visits yet" body="Tap “Let’s go” on a pick or “Log visit” on any place." />
        ) : view === 'visits' ? (
          visits.map((v) => (
            <Card key={v.id} onPress={() => open(v.place_id)}>
              <Row>
                <View style={{ flex: 1 }}>
                  <ThemedText type="smallBold">{v.name}</ThemedText>
                  <ThemedText type="small" themeColor="textSecondary">
                    {new Date(v.visited_at).toLocaleDateString()} · {label(v.cuisine)}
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
                    {[label(h.cuisine), priceLabel(h.price_level), `been ${h.count}×`, `last ${new Date(h.lastVisited).toLocaleDateString()}`]
                      .filter(Boolean)
                      .join(' · ')}
                  </ThemedText>
                </View>
                <Pressable
                  hitSlop={8}
                  accessibilityLabel="Favorite"
                  onPress={() => setFavorite(h.place_id, !h.favorite).then(d.refreshHistory)}>
                  <Ionicons name={h.favorite ? 'heart' : 'heart-outline'} size={22} color={t.accentInk} />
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
