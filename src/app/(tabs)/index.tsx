import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { RestaurantCard } from '@/components/restaurant-card';
import { ThemedText } from '@/components/themed-text';
import { Button, Chip, Empty, Row, Screen, Title } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { activeFilterCount, distanceMiles } from '@/lib/filters';
import { useData } from '@/providers/data';

const RADII = [1, 3, 5, 10, 25];
type Sort = 'distance' | 'rating' | 'name';

export default function Explore() {
  const t = useTheme();
  const d = useData();
  const [sort, setSort] = useState<Sort>('distance');
  const visitCounts = useMemo(() => new Map(d.history.map((h) => [h.place_id, h.count])), [d.history]);
  const nFilters = activeFilterCount(d.filters);

  const sorted = useMemo(() => {
    const list = [...d.filtered];
    if (sort === 'rating') list.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    else if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    else if (d.origin) {
      const o = d.origin;
      const dist = (r: (typeof list)[number]) => (r.lat == null || r.lng == null ? 1e9 : distanceMiles(o.lat, o.lng, r.lat, r.lng));
      list.sort((a, b) => dist(a) - dist(b));
    }
    return list;
  }, [d.filtered, d.origin, sort]);

  return (
    <Screen>
      <Title sub="Every restaurant around you, filtered your way.">Explore</Title>

      <View style={[styles.searchBar, { backgroundColor: t.backgroundElement, borderColor: t.border }]}>
        <Ionicons name="search" size={18} color={t.textSecondary} />
        <TextInput
          style={[styles.input, { color: t.text }]}
          placeholder="Near me, or type a city / neighborhood"
          placeholderTextColor={t.textSecondary}
          value={d.area}
          onChangeText={d.setArea}
          returnKeyType="search"
          onSubmitEditing={() => d.runSearch()}
        />
        <Pressable onPress={() => d.runSearch({ useGps: true })} hitSlop={8} accessibilityLabel="Use my location">
          <Ionicons name="locate" size={20} color={t.accent} />
        </Pressable>
      </View>

      {!d.area ? (
        <Row wrap gap={6}>
          <ThemedText type="small" themeColor="textSecondary">
            Within
          </ThemedText>
          {RADII.map((m) => (
            <Chip key={m} label={`${m} mi`} selected={d.radiusMiles === m} onPress={() => d.setRadiusMiles(m)} />
          ))}
        </Row>
      ) : null}

      <Row>
        <Button label={d.results.length ? 'Search again' : 'Find restaurants'} icon="restaurant" onPress={() => d.runSearch()} loading={d.searching} style={{ flex: 1 }} />
        <Button
          label={nFilters ? `Filters (${nFilters})` : 'Filters'}
          icon="options"
          variant="secondary"
          onPress={() => router.push('/filters')}
        />
      </Row>

      {d.searchError ? <ThemedText style={{ color: '#D93A2B' }}>{d.searchError}</ThemedText> : null}

      {d.searching && !d.results.length ? (
        <ActivityIndicator style={{ marginTop: Spacing.five }} color={t.accent} />
      ) : !d.results.length ? (
        <Empty icon="restaurant-outline" title="No search yet" body="Tap Find restaurants to load everything nearby." />
      ) : (
        <>
          <Row wrap gap={6}>
            <ThemedText type="small" themeColor="textSecondary" style={{ marginRight: 'auto' }}>
              {sorted.length} of {d.results.length} places
            </ThemedText>
            {(['distance', 'rating', 'name'] as Sort[]).map((s) => (
              <Chip key={s} label={s[0].toUpperCase() + s.slice(1)} selected={sort === s} onPress={() => setSort(s)} />
            ))}
          </Row>
          {sorted.length ? (
            sorted.map((r) => (
              <RestaurantCard
                key={r.id}
                r={r}
                origin={d.area ? null : d.origin}
                tags={d.tags}
                visitedCount={visitCounts.get(r.id)}
                favorite={d.favorites.has(r.id)}
              />
            ))
          ) : (
            <Empty icon="funnel-outline" title="Nothing matches" body="Loosen a filter or two." />
          )}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: Spacing.three,
  },
  input: { flex: 1, paddingVertical: 14, fontSize: 16 },
});
