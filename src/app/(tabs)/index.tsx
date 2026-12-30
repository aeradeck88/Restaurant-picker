import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, TextInput, View } from 'react-native';

import { AdBanner } from '@/components/ad-banner';
import { PlaceCard } from '@/components/place-card';
import { ThemedText } from '@/components/themed-text';
import { Button, Chip, Empty, GoogleCredit, KIND_OPTIONS, Row, Screen, Segmented, Title } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { CATEGORIES } from '@/lib/activities';
import { activeFilterCount, activeFunFilterCount, distanceMiles } from '@/lib/filters';
import type { Kind } from '@/lib/types';
import { useData, useKind } from '@/providers/data';

const RADII = [1, 3, 5, 10, 25];
type Sort = 'distance' | 'rating' | 'name';

export default function Explore() {
  const t = useTheme();
  const d = useData();
  const [kind, setKind] = useState<Kind>('food');
  const k = useKind(kind);
  const [sort, setSort] = useState<Sort>('distance');
  const visitCounts = useMemo(() => new Map(d.history.map((h) => [h.place_id, h.count])), [d.history]);
  const nFilters = kind === 'food' ? activeFilterCount(d.filters, d.party) : activeFunFilterCount(d.funFilters, d.party);
  const stale = k.results.length > 0 && d.searchedKey[kind] !== d.locationKey;

  const sorted = useMemo(() => {
    const list = [...k.filtered];
    if (sort === 'rating') list.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    else if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
    else if (d.origin && !d.area) {
      const o = d.origin;
      const dist = (r: (typeof list)[number]) => (r.lat == null || r.lng == null ? 1e9 : distanceMiles(o.lat, o.lng, r.lat, r.lng));
      list.sort((a, b) => dist(a) - dist(b));
    }
    return list;
  }, [k.filtered, d.origin, d.area, sort]);

  // quick category chips for fun (filters locally; search covers all categories by default)
  const quickCats = kind === 'fun' ? CATEGORIES.filter((c) => k.results.some((r) => r.group === c.id)) : [];

  return (
    <Screen>
      <Title sub={kind === 'food' ? 'Every restaurant around you, filtered your way.' : 'Things to do nearby: games, shows, outdoors and more.'}>
        Explore
      </Title>

      <Segmented value={kind} options={KIND_OPTIONS} onChange={setKind} />

      <View style={[styles.searchBar, { backgroundColor: t.backgroundElement, borderColor: t.border }]}>
        <Ionicons name="search" size={18} color={t.textSecondary} />
        <TextInput
          style={[styles.input, { color: t.text }]}
          placeholder="Near me, or type a city / neighborhood"
          placeholderTextColor={t.textSecondary}
          value={d.area}
          onChangeText={d.setArea}
          returnKeyType="search"
          onSubmitEditing={() => k.run()}
        />
        <Pressable onPress={() => k.run({ useGps: true })} hitSlop={8} accessibilityLabel="Use my location">
          <Ionicons name="locate" size={20} color={t.accentInk} />
        </Pressable>
      </View>

      <Row wrap gap={6}>
        <ThemedText type="small" themeColor="textSecondary">
          {d.area ? 'Around it, within' : 'Within'}
        </ThemedText>
        {RADII.map((m) => (
          <Chip key={m} label={`${m} mi`} selected={d.radiusMiles === m} onPress={() => d.setRadiusMiles(m)} />
        ))}
      </Row>

      <Row>
        <Button
          label={k.results.length ? (stale ? 'Search here' : 'Search again') : kind === 'food' ? 'Find restaurants' : 'Find things to do'}
          icon={kind === 'food' ? 'restaurant' : 'sparkles'}
          onPress={() => k.run()}
          loading={k.searching}
          style={{ flex: 1 }}
        />
        <Button
          label={nFilters ? `Filters (${nFilters})` : 'Filters'}
          icon="options"
          variant="secondary"
          onPress={() => router.push({ pathname: '/filters', params: { kind } })}
        />
      </Row>

      {k.error ? <ThemedText style={{ color: '#D93A2B' }}>{k.error}</ThemedText> : null}

      {k.searching && !k.results.length ? (
        <ActivityIndicator style={{ marginTop: Spacing.five }} color={t.accentInk} />
      ) : !k.results.length ? (
        <Empty
          mo="pointing"
          title="No search yet"
          body={kind === 'food' ? 'Tap Find restaurants to load everything nearby.' : 'Tap Find things to do to load activities nearby.'}
        />
      ) : (
        <>
          {quickCats.length > 1 ? (
            <Row wrap gap={6}>
              <Chip label="All" selected={!d.funFilters.categories.length} onPress={() => d.setFunFilters({ ...d.funFilters, categories: [] })} />
              {quickCats.map((c) => (
                <Chip
                  key={c.id}
                  label={c.label}
                  icon={c.icon}
                  selected={d.funFilters.categories.length === 1 && d.funFilters.categories[0] === c.id}
                  onPress={() => d.setFunFilters({ ...d.funFilters, categories: [c.id] })}
                />
              ))}
            </Row>
          ) : null}
          <Row wrap gap={6}>
            <ThemedText type="small" themeColor="textSecondary" style={{ marginRight: 'auto' }}>
              {sorted.length} of {k.results.length} places
            </ThemedText>
            {(['distance', 'rating', 'name'] as Sort[]).map((s) => (
              <Chip key={s} label={s[0].toUpperCase() + s.slice(1)} selected={sort === s} onPress={() => setSort(s)} />
            ))}
            <Chip label="Map" icon="map" onPress={() => router.push({ pathname: '/map', params: { kind } })} />
          </Row>
          {sorted.length ? (
            <>
              {sorted.map((r, i) => (
                <View key={r.id} style={{ gap: Spacing.three }}>
                  <PlaceCard
                    r={r}
                    kind={kind}
                    origin={d.area ? null : d.origin}
                    tags={d.tags}
                    visitedCount={visitCounts.get(r.id)}
                    favorite={d.favorites.has(r.id)}
                  />
                  {i === 4 ? <AdBanner /> : null}
                </View>
              ))}
              <GoogleCredit />
            </>
          ) : (
            <Empty mo="shrugging" title="Nothing matches" body="Loosen a filter or raise the budget. Even Mo can’t pick from nothing." />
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
