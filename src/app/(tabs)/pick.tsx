import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { AdBanner } from '@/components/ad-banner';
import { Mo } from '@/components/mo';
import { ThemedText } from '@/components/themed-text';
import { Button, Card, Empty, KIND_OPTIONS, Row, Screen, Segmented, Title, type IconName } from '@/components/ui';
import { Display, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { activityInfo, matchesFun } from '@/lib/activities';
import { logVisit } from '@/lib/api';
import { remindToRate } from '@/lib/notify';
import { costLabel } from '@/lib/cost';
import { cuisineLabel, mainCuisine, priceLabel } from '@/lib/cuisines';
import { activeFilterCount, activeFunFilterCount } from '@/lib/filters';
import { historyToRestaurant, pick, type Pick } from '@/lib/picker';
import { remember } from '@/lib/place-cache';
import type { Kind, PickMode, PlaceHistory } from '@/lib/types';
import { useData, useKind } from '@/providers/data';

const MODES: { mode: PickMode; title: string; body: Record<Kind, string>; icon: IconName }[] = [
  { mode: 'random', title: 'Surprise me', body: { food: 'Anything that matches', fun: 'Anything that matches' }, icon: 'dice' },
  { mode: 'new', title: 'Somewhere new', body: { food: 'Places you haven’t been', fun: 'Stuff you haven’t done' }, icon: 'sparkles' },
  { mode: 'reliable', title: 'Old reliable', body: { food: 'Your trusted go-tos', fun: 'Your proven good times' }, icon: 'shield-checkmark' },
  { mode: 'discover', title: 'New, but my style', body: { food: 'Unvisited, matched to your taste', fun: 'New, like what you enjoy' }, icon: 'heart-circle' },
];

export default function PickScreen() {
  const t = useTheme();
  const d = useData();
  const [kind, setKind] = useState<Kind>('food');
  const k = useKind(kind);
  const [mode, setMode] = useState<PickMode>('discover');
  const [result, setResult] = useState<Pick | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [spinName, setSpinName] = useState<string | null>(null);
  const [logging, setLogging] = useState(false);
  const seen = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearInterval(timer.current);
    },
    [],
  );

  // switching food/fun clears the last pick
  useEffect(() => {
    setResult(null);
    setMessage(null);
  }, [kind]);

  const needsSearch = mode !== 'reliable' && !k.results.length;
  const history = d.historyFor(kind);

  // does a past place still fit the current filters? (for "old reliable")
  const historyMatches = (h: PlaceHistory) => {
    if (kind === 'fun') return matchesFun(historyToRestaurant(h), { ...d.funFilters, openNow: false, minRating: 0 });
    const f = d.filters;
    if (f.cuisines.length && !f.cuisines.some((c) => h.types.includes(c) || h.cuisine === c)) return false;
    if (f.prices.length && h.price_level != null && !f.prices.includes(Math.max(1, h.price_level))) return false;
    return true;
  };

  function go(reroll = false) {
    if (!reroll) seen.current = new Set();
    const res = pick(mode, k.filtered, history, historyMatches, seen.current, kind, d.tasteSeed(kind));
    if (!res.pick) {
      setResult(null);
      setMessage(res.empty ?? 'Nothing to pick from.');
      return;
    }
    const chosen = res.pick;
    seen.current.add(chosen.restaurant.id);
    setMessage(null);
    setResult(null);

    // quick shuffle animation through names, then land
    const names = (k.filtered.length ? k.filtered : [chosen.restaurant]).map((r) => r.name);
    let ticks = 0;
    if (timer.current) clearInterval(timer.current);
    timer.current = setInterval(() => {
      setSpinName(names[Math.floor(Math.random() * names.length)]);
      if (++ticks >= 14) {
        clearInterval(timer.current!);
        timer.current = null;
        setSpinName(null);
        setResult(chosen);
        remember(chosen.restaurant);
        if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success);
      }
    }, 70);
  }

  async function letsGo() {
    if (!result) return;
    setLogging(true);
    try {
      await logVisit(result.restaurant, null, kind);
      await d.refreshHistory();
      remindToRate([result.restaurant]).catch(() => {});
      Alert.alert('Enjoy!', `${result.restaurant.name} is in your history. Mo will ask how it was tomorrow morning.`);
    } catch (e) {
      Alert.alert('Could not log visit', String(e));
    } finally {
      setLogging(false);
    }
  }

  const r = result?.restaurant;
  const nFilters = kind === 'food' ? activeFilterCount(d.filters, d.party) : activeFunFilterCount(d.funFilters, d.party);
  const meta = r
    ? kind === 'fun'
      ? [activityInfo(r).label, costLabel(r, 'fun'), r.rating ? `${r.rating.toFixed(1)}★` : null]
      : [cuisineLabel(mainCuisine(r.types, r.primaryType)), priceLabel(r.priceLevel), r.rating ? `${r.rating.toFixed(1)}★` : null]
    : [];

  return (
    <Screen>
      <Title sub={`${k.filtered.length} places in play${nFilters ? ` · ${nFilters} filter${nFilters > 1 ? 's' : ''}` : ''}`}>Pick for me</Title>

      <Segmented value={kind} options={KIND_OPTIONS} onChange={setKind} />

      <View style={styles.grid}>
        {MODES.map((m) => {
          const on = mode === m.mode;
          return (
            <Pressable
              key={m.mode}
              onPress={() => setMode(m.mode)}
              accessibilityRole="button"
              accessibilityState={{ selected: on }}
              style={[styles.mode, { backgroundColor: on ? t.accent : t.backgroundElement, borderColor: on ? t.accent : t.border }]}>
              <Ionicons name={m.icon} size={24} color={on ? t.accentText : t.accentInk} />
              <ThemedText type="smallBold" style={{ color: on ? t.accentText : t.text, fontFamily: Display.bold, fontSize: 16 }}>
                {m.title}
              </ThemedText>
              <ThemedText style={{ fontSize: 12, lineHeight: 16, color: on ? t.accentText : t.textSecondary }}>{m.body[kind]}</ThemedText>
            </Pressable>
          );
        })}
      </View>

      {needsSearch ? (
        <Empty
          mo="shrugging"
          title="Search first"
          body={`Load ${kind === 'food' ? 'restaurants' : 'things to do'} on Explore, then come back to pick.`}
          action={<Button label="Go to Explore" variant="secondary" onPress={() => router.navigate('/')} />}
        />
      ) : (
        <Button label="Pick!" icon="shuffle" onPress={() => go(false)} disabled={!!spinName} />
      )}

      {spinName ? (
        <Card style={{ alignItems: 'center', paddingVertical: Spacing.four, gap: Spacing.two }}>
          <Mo pose="spinning" size={120} motion="wobble" decorative />
          <ThemedText style={{ fontSize: 22, fontWeight: '700', opacity: 0.6 }} numberOfLines={1}>
            {spinName}
          </ThemedText>
        </Card>
      ) : null}

      {message ? <Empty mo="shrugging" title={message} /> : null}

      {r && result ? (
        <Card style={{ borderColor: t.accent, borderWidth: 2, gap: Spacing.three }}>
          <Mo pose="celebrating" size={110} motion="pop" decorative />
          <View style={{ gap: 4 }}>
            <ThemedText type="small" style={{ color: t.accentInk, fontWeight: '700' }}>
              {result.reason}
            </ThemedText>
            <ThemedText style={{ fontSize: 30, lineHeight: 34, fontFamily: Display.extraBold }}>{r.name}</ThemedText>
            <ThemedText themeColor="textSecondary">{meta.filter(Boolean).join(' · ')}</ThemedText>
          </View>
          <Button label="Let’s go" icon="checkmark-circle" onPress={letsGo} loading={logging} />
          <Row>
            <Button label="Reroll" icon="refresh" variant="secondary" style={{ flex: 1 }} onPress={() => go(true)} />
            <Button
              label="Details"
              icon="information-circle"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => router.push({ pathname: '/place/[id]', params: { id: r.id, kind } })}
            />
            <Button label="" icon="navigate" variant="secondary" onPress={() => r.mapsUrl && Linking.openURL(r.mapsUrl)} />
          </Row>
        </Card>
      ) : null}
      <AdBanner />
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  mode: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: 16, padding: Spacing.three, gap: 4 },
});
