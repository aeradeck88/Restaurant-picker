import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { View } from 'react-native';

import { activityInfo } from '@/lib/activities';
import { costLabel } from '@/lib/cost';
import { cuisineLabel, mainCuisine, priceLabel } from '@/lib/cuisines';
import { distanceMiles, tagYes } from '@/lib/filters';
import { remember } from '@/lib/place-cache';
import type { Kind, Restaurant, TagSummary } from '@/lib/types';
import { useTheme } from '@/hooks/use-theme';
import { ThemedText } from './themed-text';
import { Badge, Card, Row } from './ui';

export function PlaceCard({
  r,
  kind = 'food',
  origin,
  tags,
  visitedCount,
  favorite,
}: {
  r: Restaurant;
  kind?: Kind;
  origin?: { lat: number; lng: number } | null;
  tags?: TagSummary;
  visitedCount?: number;
  favorite?: boolean;
}) {
  const t = useTheme();
  const miles = origin && r.lat != null && r.lng != null ? distanceMiles(origin.lat, origin.lng, r.lat, r.lng) : null;
  const info = kind === 'fun' ? activityInfo(r) : null;
  const what = info ? info.label : cuisineLabel(mainCuisine(r.types, r.primaryType));
  const price = kind === 'fun' ? costLabel(r, 'fun') : priceLabel(r.priceLevel);
  const when = r.event ? eventWhen(r.event) : null;
  const meta = [when, what, price, miles != null ? `${miles.toFixed(1)} mi` : null].filter(Boolean).join(' · ');

  return (
    <Card
      onPress={() => {
        remember(r);
        router.push({ pathname: '/place/[id]', params: { id: r.id, kind } });
      }}>
      <Row>
        <View style={{ flex: 1, gap: 2 }}>
          <Row gap={6}>
            <ThemedText type="smallBold" style={{ fontSize: 16, flexShrink: 1 }} numberOfLines={1}>
              {r.name}
            </ThemedText>
            {favorite ? <Ionicons name="heart" size={14} color={t.accentInk} /> : null}
          </Row>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {meta}
          </ThemedText>
        </View>
        {r.rating != null ? (
          <Row gap={2}>
            <Ionicons name="star" size={14} color={t.accentInk} />
            <ThemedText type="smallBold">{r.rating.toFixed(1)}</ThemedText>
          </Row>
        ) : null}
      </Row>
      <Row wrap gap={6}>
        {r.openNow === true ? <Badge label="Open" tone="good" /> : r.openNow === false ? <Badge label="Closed" /> : null}
        {r.event ? <Badge label={r.event.venue ?? 'Event'} tone="accent" /> : visitedCount ? <Badge label={`Been ${visitedCount}×`} tone="accent" /> : <Badge label="New to you" />}
        {info && !r.event ? <Badge label={info.setting === 'indoor' ? 'Indoor' : info.setting === 'outdoor' ? 'Outdoor' : 'In & out'} /> : null}
        {kind === 'food' && r.delivery ? <Badge label="Delivers" /> : null}
        {kind === 'food' && tags && tagYes(tags, r.id, 'doordash') ? <Badge label="DoorDash" /> : null}
        {kind === 'food' && r.vegetarian ? <Badge label="Veg options" /> : null}
      </Row>
    </Card>
  );
}

/** "Fri 7:30 PM" in the venue's local time. */
export function eventWhen(e: NonNullable<Restaurant['event']>): string | null {
  if (!e.localDate) return null;
  const [y, m, d] = e.localDate.split('-').map(Number);
  const [hh, mm] = (e.localTime ?? '').split(':').map(Number);
  const dt = new Date(y, m - 1, d, hh || 0, mm || 0);
  const day = dt.toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
  return e.localTime ? `${day} ${dt.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' })}` : day;
}
