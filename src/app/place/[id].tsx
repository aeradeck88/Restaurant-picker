import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Badge, Button, Card, Chip, Empty, Row, Screen, Section, Stars } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchMyTags, getPhotoUri, logVisit, setFavorite, voteTag } from '@/lib/api';
import { cuisineLabel, DIET_LABELS, mainCuisine, priceLabel } from '@/lib/cuisines';
import { historyToRestaurant } from '@/lib/picker';
import { recall } from '@/lib/place-cache';
import type { CommunityTag } from '@/lib/types';
import { useData } from '@/providers/data';

const TAGS: CommunityTag[] = ['doordash', 'vegan', 'gluten_free', 'halal', 'kosher', 'dairy_free', 'nut_free'];

export default function PlaceScreen() {
  const t = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const d = useData();
  const hist = d.history.find((h) => h.place_id === id);
  const r = recall(id) ?? (hist ? historyToRestaurant(hist) : undefined);
  const visits = d.visits.filter((v) => v.place_id === id);
  const fav = d.favorites.has(id);

  const [photo, setPhoto] = useState<string | null>(null);
  const [myTags, setMyTags] = useState<Partial<Record<CommunityTag, boolean>>>({});
  const [busy, setBusy] = useState(false);
  const [rating, setRating] = useState<number | null>(null);

  useEffect(() => {
    if (r?.photoName) getPhotoUri(r.photoName).then(setPhoto);
    fetchMyTags(id).then(setMyTags).catch(() => {});
  }, [id, r?.photoName]);

  const vote = useCallback(
    async (tag: CommunityTag, value: boolean) => {
      const next = myTags[tag] === value ? null : value;
      setMyTags((m) => ({ ...m, [tag]: next ?? undefined }));
      try {
        await voteTag(id, tag, next);
        await d.refreshTags();
      } catch (e) {
        Alert.alert('Could not save tag', String(e));
      }
    },
    [id, myTags, d],
  );

  if (!r) return <Empty icon="alert-circle-outline" title="Place not loaded" body="Search again from Explore." />;

  async function wentHere() {
    if (!r) return;
    setBusy(true);
    try {
      await logVisit(r, rating);
      await d.refreshHistory();
      setRating(null);
      Alert.alert('Logged', `Added ${r.name} to your history.`);
    } catch (e) {
      Alert.alert('Could not log visit', String(e));
    } finally {
      setBusy(false);
    }
  }

  async function toggleFav() {
    await setFavorite(id, !fav);
    await d.refreshHistory();
  }

  const summary = d.tags[id] ?? {};
  const meta = [cuisineLabel(mainCuisine(r.types, r.primaryType)), priceLabel(r.priceLevel)].filter(Boolean).join(' · ');

  return (
    <>
      <Stack.Screen
        options={{
          title: r.name,
          headerRight: () => (
            <Ionicons name={fav ? 'heart' : 'heart-outline'} size={24} color={t.accent} onPress={toggleFav} accessibilityLabel="Favorite" />
          ),
        }}
      />
      <Screen underHeader>
        {photo ? <Image source={{ uri: photo }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 16 }} contentFit="cover" /> : null}

        <View style={{ gap: 4 }}>
          <ThemedText style={{ fontSize: 26, lineHeight: 32, fontWeight: '800' }}>{r.name}</ThemedText>
          <ThemedText themeColor="textSecondary">{meta}</ThemedText>
          {r.address ? (
            <ThemedText type="small" themeColor="textSecondary">
              {r.address}
            </ThemedText>
          ) : null}
        </View>

        <Row wrap gap={6}>
          {r.rating != null ? <Badge label={`${r.rating.toFixed(1)}★ · ${r.ratingCount} reviews`} tone="accent" /> : null}
          {r.openNow === true ? <Badge label="Open now" tone="good" /> : r.openNow === false ? <Badge label="Closed now" /> : null}
          {r.dineIn ? <Badge label="Dine-in" /> : null}
          {r.takeout ? <Badge label="Takeout" /> : null}
          {r.delivery ? <Badge label="Delivers" /> : null}
          {r.vegetarian ? <Badge label="Vegetarian options" /> : null}
        </Row>

        <Row>
          <Button
            label="Directions"
            icon="navigate"
            variant="secondary"
            style={{ flex: 1 }}
            onPress={() => r.mapsUrl && Linking.openURL(r.mapsUrl)}
            disabled={!r.mapsUrl}
          />
          <Button
            label="DoorDash"
            icon="bicycle"
            variant="secondary"
            style={{ flex: 1 }}
            onPress={() => Linking.openURL(`https://www.doordash.com/search/store/${encodeURIComponent(r.name)}/`)}
          />
        </Row>

        <Card>
          <ThemedText type="smallBold">I went here</ThemedText>
          <Row>
            <View style={{ flex: 1 }}>
              <Stars value={rating} onChange={setRating} />
            </View>
            <Button label="Log visit" icon="checkmark" onPress={wentHere} loading={busy} />
          </Row>
          <ThemedText type="small" themeColor="textSecondary">
            Rating is optional. 4★+ makes it an “old reliable”.
          </ThemedText>
        </Card>

        <Section title="Community tags">
          <ThemedText type="small" themeColor="textSecondary">
            Help everyone filter. Tap yes or no; tap again to clear.
          </ThemedText>
          {TAGS.map((tag) => {
            const s = summary[tag];
            return (
              <Row key={tag}>
                <View style={{ flex: 1 }}>
                  <ThemedText>{DIET_LABELS[tag]}</ThemedText>
                  {s ? (
                    <ThemedText type="small" themeColor="textSecondary">
                      {s.yes} yes · {s.no} no
                    </ThemedText>
                  ) : null}
                </View>
                <Chip label="Yes" icon="checkmark" selected={myTags[tag] === true} onPress={() => vote(tag, true)} />
                <Chip label="No" icon="close" selected={myTags[tag] === false} onPress={() => vote(tag, false)} />
              </Row>
            );
          })}
        </Section>

        {visits.length ? (
          <Section title={`Your visits (${visits.length})`}>
            {visits.map((v) => (
              <Row key={v.id}>
                <ThemedText style={{ flex: 1 }}>{new Date(v.visited_at).toLocaleDateString()}</ThemedText>
                <Stars value={v.rating} size={16} />
              </Row>
            ))}
          </Section>
        ) : null}
        <View style={{ height: Spacing.four }} />
      </Screen>
    </>
  );
}
