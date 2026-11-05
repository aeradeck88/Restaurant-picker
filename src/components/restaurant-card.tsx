import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { View } from 'react-native';

import { cuisineLabel, mainCuisine, priceLabel } from '@/lib/cuisines';
import { distanceMiles, tagYes } from '@/lib/filters';
import { remember } from '@/lib/place-cache';
import type { Restaurant, TagSummary } from '@/lib/types';
import { useTheme } from '@/hooks/use-theme';
import { ThemedText } from './themed-text';
import { Badge, Card, Row } from './ui';

export function RestaurantCard({
  r,
  origin,
  tags,
  visitedCount,
  favorite,
}: {
  r: Restaurant;
  origin?: { lat: number; lng: number } | null;
  tags?: TagSummary;
  visitedCount?: number;
  favorite?: boolean;
}) {
  const t = useTheme();
  const miles = origin && r.lat != null && r.lng != null ? distanceMiles(origin.lat, origin.lng, r.lat, r.lng) : null;
  const meta = [cuisineLabel(mainCuisine(r.types, r.primaryType)), priceLabel(r.priceLevel), miles != null ? `${miles.toFixed(1)} mi` : null]
    .filter(Boolean)
    .join(' · ');

  return (
    <Card
      onPress={() => {
        remember(r);
        router.push({ pathname: '/place/[id]', params: { id: r.id } });
      }}>
      <Row>
        <View style={{ flex: 1, gap: 2 }}>
          <Row gap={6}>
            <ThemedText type="smallBold" style={{ fontSize: 16, flexShrink: 1 }} numberOfLines={1}>
              {r.name}
            </ThemedText>
            {favorite ? <Ionicons name="heart" size={14} color={t.accent} /> : null}
          </Row>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {meta}
          </ThemedText>
        </View>
        {r.rating != null ? (
          <Row gap={2}>
            <Ionicons name="star" size={14} color={t.accent} />
            <ThemedText type="smallBold">{r.rating.toFixed(1)}</ThemedText>
          </Row>
        ) : null}
      </Row>
      <Row wrap gap={6}>
        {r.openNow === true ? <Badge label="Open" tone="good" /> : r.openNow === false ? <Badge label="Closed" /> : null}
        {visitedCount ? <Badge label={`Been ${visitedCount}×`} tone="accent" /> : <Badge label="New to you" />}
        {r.delivery ? <Badge label="Delivers" /> : null}
        {tags && tagYes(tags, r.id, 'doordash') ? <Badge label="DoorDash" /> : null}
        {r.vegetarian ? <Badge label="Veg options" /> : null}
      </Row>
    </Card>
  );
}
