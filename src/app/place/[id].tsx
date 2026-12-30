import Ionicons from '@expo/vector-icons/Ionicons';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { eventWhen } from '@/components/place-card';
import { Badge, Button, Card, Chip, Empty, GoogleCredit, Row, Screen, Section, Stars } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { activityInfo } from '@/lib/activities';
import { offersFor } from '@/lib/affiliate';
import { setInviteDraft } from '@/lib/draft';
import { remindToRate } from '@/lib/notify';
import { fetchMyTags, getPhotoUri, historyKind, kindOf, logVisit, setFavorite, voteTag } from '@/lib/api';
import { costLabel } from '@/lib/cost';
import { cuisineLabel, DIET_LABELS, mainCuisine, priceLabel } from '@/lib/cuisines';
import { historyToRestaurant } from '@/lib/picker';
import { recall } from '@/lib/place-cache';
import type { CommunityTag, Kind, Period } from '@/lib/types';
import { useData } from '@/providers/data';

const TAGS: CommunityTag[] = ['doordash', 'vegan', 'gluten_free', 'halal', 'kosher', 'dairy_free', 'nut_free'];

export default function PlaceScreen() {
  const t = useTheme();
  const { id, kind: kindParam } = useLocalSearchParams<{ id: string; kind?: Kind }>();
  const d = useData();
  const hist = d.history.find((h) => h.place_id === id);
  const r = recall(id) ?? (hist ? historyToRestaurant(hist) : undefined);
  const kind: Kind = kindParam ?? (hist ? historyKind(hist) : r ? kindOf(r.types, r.primaryType) : 'food');
  const isFun = kind === 'fun';
  const visits = d.visits.filter((v) => v.place_id === id);
  const fav = d.favorites.has(id);

  const [photo, setPhoto] = useState<string | null>(null);
  const [myTags, setMyTags] = useState<Partial<Record<CommunityTag, boolean>>>({});
  const [busy, setBusy] = useState(false);
  const [rating, setRating] = useState<number | null>(null);

  useEffect(() => {
    if (r?.event?.image) setPhoto(r.event.image);
    else if (r?.photoName) getPhotoUri(r.photoName).then(setPhoto);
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
      await logVisit(r, rating, kind);
      await d.refreshHistory();
      if (rating == null) remindToRate([r]).catch(() => {});
      setRating(null);
      Alert.alert('Logged', rating == null ? `Added ${r.name}. Mo will ask how it was tomorrow.` : `Added ${r.name} to your history.`);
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
  const info = isFun ? activityInfo(r) : null;
  const meta = (
    info
      ? [info.label, costLabel(r, 'fun'), `usually ~${info.minutes >= 120 ? `${Math.round(info.minutes / 60)}h` : `${info.minutes} min`}`]
      : [cuisineLabel(mainCuisine(r.types, r.primaryType)), priceLabel(r.priceLevel), r.priceMin != null ? costLabel(r, 'food') : null]
  )
    .filter(Boolean)
    .join(' · ');

  return (
    <>
      <Stack.Screen
        options={{
          title: r.name,
          headerRight: () => (
            <Ionicons name={fav ? 'heart' : 'heart-outline'} size={24} color={t.accentInk} onPress={toggleFav} accessibilityLabel="Favorite" />
          ),
        }}
      />
      <Screen underHeader>
        {photo ? (
          <View style={{ gap: 4 }}>
            <Image source={{ uri: photo }} style={{ width: '100%', aspectRatio: 16 / 9, borderRadius: 16 }} contentFit="cover" />
            {r.photoCredits?.length && !r.event ? (
              <Pressable onPress={() => r.photoCredits![0].uri && Linking.openURL(r.photoCredits![0].uri)} accessibilityRole="link">
                <ThemedText type="small" themeColor="textSecondary" style={{ fontSize: 12 }}>
                  Photo: {r.photoCredits.map((c) => c.name).join(', ')}
                </ThemedText>
              </Pressable>
            ) : null}
          </View>
        ) : null}

        <View style={{ gap: 4 }}>
          <ThemedText style={{ fontSize: 26, lineHeight: 32, fontWeight: '800' }}>{r.name}</ThemedText>
          {r.event ? (
            <ThemedText type="smallBold" style={{ color: t.accentInk }}>
              {[eventWhen(r.event), r.event.venue].filter(Boolean).join(' · ')}
            </ThemedText>
          ) : null}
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
          {info ? <Badge label={info.setting === 'indoor' ? 'Indoor' : info.setting === 'outdoor' ? 'Outdoor' : 'Indoor & outdoor'} /> : null}
          {!isFun && r.dineIn ? <Badge label="Dine-in" /> : null}
          {!isFun && r.takeout ? <Badge label="Takeout" /> : null}
          {!isFun && r.delivery ? <Badge label="Delivers" /> : null}
          {!isFun && r.vegetarian ? <Badge label="Vegetarian options" /> : null}
        </Row>

        {r.periods?.length ? <Hours periods={r.periods} /> : null}

        <Row>
          <Button
            label="Directions"
            icon="navigate"
            variant="secondary"
            style={{ flex: 1 }}
            onPress={() => r.mapsUrl && Linking.openURL(r.mapsUrl)}
            disabled={!r.mapsUrl}
          />
        </Row>
        {offersFor(r, kind).length ? (
          <Row wrap>
            {offersFor(r, kind).map((o) => (
              <Button key={o.id} label={o.label} icon={o.icon} variant={o.id === 'tickets' ? 'primary' : 'secondary'} style={{ flexGrow: 1 }} onPress={() => Linking.openURL(o.url)} />
            ))}
          </Row>
        ) : null}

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

        {!isFun ? (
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
        ) : null}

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
        <Button
          label="Invite friends"
          icon="person-add"
          variant="secondary"
          onPress={() => {
            setInviteDraft({
              kind: r.event ? 'event' : 'place',
              title: r.name.slice(0, 60),
              payload: { place: r, placeKind: kind },
              startsAt: r.event?.startsAt ? new Date(r.event.startsAt) : null,
            });
            router.push('/invite-new');
          }}
        />
        <Button
          label="Something wrong with this place?"
          icon="flag-outline"
          variant="ghost"
          onPress={() => router.push({ pathname: '/report', params: { type: 'place', id: r.id, name: r.name } })}
        />
        {r.event ? (
          <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center', fontSize: 12 }}>
            Event info from Ticketmaster
          </ThemedText>
        ) : (
          <GoogleCredit extra={r.attributions} />
        )}
        <View style={{ height: Spacing.four }} />
      </Screen>
    </>
  );
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const hm = (h: number, m: number) => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d.toLocaleTimeString([], { hour: 'numeric', minute: m ? '2-digit' : undefined });
};

function Hours({ periods }: { periods: Period[] }) {
  if (periods.some((p) => !p.close)) {
    return (
      <ThemedText type="small" themeColor="textSecondary">
        Open 24 hours
      </ThemedText>
    );
  }
  const today = new Date().getDay();
  const byDay = DAYS.map((_, day) =>
    periods
      .filter((p) => p.open.day === day)
      .map((p) => `${hm(p.open.hour, p.open.minute)}–${hm(p.close!.hour, p.close!.minute)}`)
      .join(', '),
  );
  return (
    <Section title="Hours">
      {[0, 1, 2, 3, 4, 5, 6].map((i) => {
        const day = (today + i) % 7;
        return (
          <Row key={day}>
            <ThemedText type={i === 0 ? 'smallBold' : 'small'} style={{ width: 48 }}>
              {i === 0 ? 'Today' : DAYS[day]}
            </ThemedText>
            <ThemedText type={i === 0 ? 'smallBold' : 'small'} themeColor={byDay[day] ? 'text' : 'textSecondary'}>
              {byDay[day] || 'Closed'}
            </ThemedText>
          </Row>
        );
      })}
    </Section>
  );
}
