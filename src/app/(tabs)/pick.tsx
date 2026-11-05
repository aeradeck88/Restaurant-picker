import Ionicons from '@expo/vector-icons/Ionicons';
import * as Haptics from 'expo-haptics';
import * as Linking from 'expo-linking';
import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, Platform, Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Empty, Row, Screen, Title, type IconName } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { logVisit } from '@/lib/api';
import { cuisineLabel, mainCuisine, priceLabel } from '@/lib/cuisines';
import { activeFilterCount } from '@/lib/filters';
import { pick, type Pick } from '@/lib/picker';
import { remember } from '@/lib/place-cache';
import type { PickMode } from '@/lib/types';
import { useData } from '@/providers/data';

const MODES: { mode: PickMode; title: string; body: string; icon: IconName }[] = [
  { mode: 'random', title: 'Surprise me', body: 'Anything that matches', icon: 'dice' },
  { mode: 'new', title: 'Somewhere new', body: 'Places you haven’t been', icon: 'sparkles' },
  { mode: 'reliable', title: 'Old reliable', body: 'Your trusted go-tos', icon: 'shield-checkmark' },
  { mode: 'discover', title: 'New, but my style', body: 'Unvisited, matched to your taste', icon: 'heart-circle' },
];

export default function PickScreen() {
  const t = useTheme();
  const d = useData();
  const [mode, setMode] = useState<PickMode>('discover');
  const [result, setResult] = useState<Pick | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [spinName, setSpinName] = useState<string | null>(null);
  const [logging, setLogging] = useState(false);
  const seen = useRef(new Set<string>());
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => () => {
    if (timer.current) clearInterval(timer.current);
  }, []);

  const needsSearch = mode !== 'reliable' && !d.results.length;

  function go(reroll = false) {
    if (!reroll) seen.current = new Set();
    const res = pick(mode, d.filtered, d.history, d.filters, seen.current);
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
    const names = (d.filtered.length ? d.filtered : [chosen.restaurant]).map((r) => r.name);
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
      await logVisit(result.restaurant);
      await d.refreshHistory();
      Alert.alert('Enjoy!', `${result.restaurant.name} is logged in your history. Rate it later from History.`);
    } catch (e) {
      Alert.alert('Could not log visit', String(e));
    } finally {
      setLogging(false);
    }
  }

  const r = result?.restaurant;
  const nFilters = activeFilterCount(d.filters);

  return (
    <Screen>
      <Title sub={`${d.filtered.length} places in play${nFilters ? ` · ${nFilters} filter${nFilters > 1 ? 's' : ''}` : ''}`}>Pick for me</Title>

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
              <Ionicons name={m.icon} size={24} color={on ? t.accentText : t.accent} />
              <ThemedText type="smallBold" style={{ color: on ? t.accentText : t.text }}>
                {m.title}
              </ThemedText>
              <ThemedText style={{ fontSize: 12, lineHeight: 16, color: on ? t.accentText : t.textSecondary }}>{m.body}</ThemedText>
            </Pressable>
          );
        })}
      </View>

      {needsSearch ? (
        <Empty
          icon="search"
          title="Search first"
          body="Load restaurants on Explore, then come back to pick."
          action={<Button label="Go to Explore" variant="secondary" onPress={() => router.navigate('/')} />}
        />
      ) : (
        <Button label="Pick!" icon="shuffle" onPress={() => go(false)} disabled={!!spinName} />
      )}

      {spinName ? (
        <Card style={{ alignItems: 'center', paddingVertical: Spacing.five }}>
          <ThemedText style={{ fontSize: 22, fontWeight: '700', opacity: 0.6 }} numberOfLines={1}>
            {spinName}
          </ThemedText>
        </Card>
      ) : null}

      {message ? <Empty icon="sad-outline" title={message} /> : null}

      {r && result ? (
        <Card style={{ borderColor: t.accent, borderWidth: 2, gap: Spacing.three }}>
          <View style={{ gap: 4 }}>
            <ThemedText type="small" style={{ color: t.accent, fontWeight: '700' }}>
              {result.reason}
            </ThemedText>
            <ThemedText style={{ fontSize: 28, lineHeight: 34, fontWeight: '800' }}>{r.name}</ThemedText>
            <ThemedText themeColor="textSecondary">
              {[cuisineLabel(mainCuisine(r.types, r.primaryType)), priceLabel(r.priceLevel), r.rating ? `${r.rating.toFixed(1)}★` : null]
                .filter(Boolean)
                .join(' · ')}
            </ThemedText>
          </View>
          <Button label="Let’s go" icon="checkmark-circle" onPress={letsGo} loading={logging} />
          <Row>
            <Button label="Reroll" icon="refresh" variant="secondary" style={{ flex: 1 }} onPress={() => go(true)} />
            <Button
              label="Details"
              icon="information-circle"
              variant="secondary"
              style={{ flex: 1 }}
              onPress={() => router.push({ pathname: '/place/[id]', params: { id: r.id } })}
            />
            <Button label="" icon="navigate" variant="secondary" onPress={() => r.mapsUrl && Linking.openURL(r.mapsUrl)} />
          </Row>
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: Spacing.two },
  mode: { flexBasis: '47%', flexGrow: 1, borderWidth: 1, borderRadius: 16, padding: Spacing.three, gap: 4 },
});
