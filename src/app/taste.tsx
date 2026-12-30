import { router } from 'expo-router';
import { useState } from 'react';
import { Alert, View } from 'react-native';

import { Mo } from '@/components/mo';
import { ThemedText } from '@/components/themed-text';
import { Button, Chip, Row, Screen, Section } from '@/components/ui';
import { activityLabel } from '@/lib/activities';
import { updateProfile } from '@/lib/api';
import { CUISINES } from '@/lib/cuisines';
import { useData } from '@/providers/data';

const FOOD_PICKS = [
  'mexican_restaurant', 'italian_restaurant', 'pizza_restaurant', 'hamburger_restaurant', 'chinese_restaurant',
  'japanese_restaurant', 'sushi_restaurant', 'thai_restaurant', 'indian_restaurant', 'american_restaurant',
  'barbecue_restaurant', 'seafood_restaurant', 'steak_house', 'mediterranean_restaurant', 'korean_restaurant',
  'vietnamese_restaurant', 'breakfast_restaurant', 'vegetarian_restaurant',
];
const FUN_PICKS = [
  'bowling_alley', 'video_arcade', 'escape room', 'mini golf', 'movie_theater', 'comedy_club', 'live_music_venue',
  'museum', 'aquarium', 'park', 'hiking_area', 'zoo', 'amusement_park', 'climbing gym', 'karaoke', 'bar', 'event',
];
const label = (type: string) => CUISINES.find((c) => c.type === type)?.label ?? type;

export default function Taste() {
  const d = useData();
  const [food, setFood] = useState<string[]>(d.profile?.liked_cuisines ?? []);
  const [fun, setFun] = useState<string[]>(d.profile?.liked_activities ?? []);
  const [saving, setSaving] = useState(false);
  const toggle = (set: typeof setFood) => (k: string) => set((cur) => (cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k]));

  async function done(skip = false) {
    setSaving(true);
    try {
      const patch = skip ? { onboarded: true } : { liked_cuisines: food, liked_activities: fun, onboarded: true };
      await updateProfile(patch);
      if (d.profile) d.setProfile({ ...d.profile, ...patch });
      router.back();
    } catch (e) {
      Alert.alert('Could not save', String(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen underHeader>
      <View style={{ alignItems: 'center', gap: 4 }}>
        <Mo pose="pointing" size={110} motion="bob" decorative />
        <ThemedText type="smallBold" style={{ fontSize: 18, textAlign: 'center' }}>
          Tell Mo what you like
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" style={{ textAlign: 'center' }}>
          Pick a few. It makes “New, but my style” good from day one. Change it any time in Me.
        </ThemedText>
      </View>

      <Section title={`Food you love${food.length ? ` (${food.length})` : ''}`}>
        <Row wrap gap={6}>
          {FOOD_PICKS.map((k) => (
            <Chip key={k} label={label(k)} selected={food.includes(k)} onPress={() => toggle(setFood)(k)} />
          ))}
        </Row>
      </Section>

      <Section title={`Fun you’re into${fun.length ? ` (${fun.length})` : ''}`}>
        <Row wrap gap={6}>
          {FUN_PICKS.map((k) => (
            <Chip key={k} label={k === 'event' ? 'Concerts & games' : activityLabel(k) ?? k} selected={fun.includes(k)} onPress={() => toggle(setFun)(k)} />
          ))}
        </Row>
      </Section>

      <Button label="Done" icon="checkmark" onPress={() => done(false)} loading={saving} disabled={!food.length && !fun.length} />
      <Button label="Skip for now" variant="ghost" onPress={() => done(true)} disabled={saving} />
    </Screen>
  );
}
