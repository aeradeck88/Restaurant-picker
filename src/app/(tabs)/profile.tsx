import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Chip, Row, Screen, Section, Title } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import * as Linking from 'expo-linking';

import { showAdPrivacyOptions } from '@/lib/ads';
import { deleteMyAccount, fetchProfile, updateProfile } from '@/lib/api';
import { LINKS } from '@/lib/config';
import { checkName } from '@/lib/moderation';
import { usePlus } from '@/providers/plus';
import { DIET_LABELS } from '@/lib/cuisines';
import { supabase } from '@/lib/supabase';
import type { DietTag } from '@/lib/types';
import { useAuth } from '@/providers/auth';
import { useData } from '@/providers/data';

const DIETS: DietTag[] = ['vegetarian', 'vegan', 'gluten_free', 'halal', 'kosher', 'dairy_free', 'nut_free'];

export default function Profile() {
  const t = useTheme();
  const { session } = useAuth();
  const d = useData();
  const [name, setName] = useState('');
  const [dietary, setDietary] = useState<DietTag[]>([]);
  const [saving, setSaving] = useState(false);
  const plus = usePlus();

  useEffect(() => {
    fetchProfile()
      .then((p) => {
        if (!p) return;
        setName(p.display_name ?? '');
        setDietary((p.dietary ?? []) as DietTag[]);
      })
      .catch(() => {});
  }, []);

  async function save() {
    const bad = name.trim() ? checkName(name, 'Name') : null;
    if (bad) return Alert.alert(bad);
    setSaving(true);
    try {
      await updateProfile({ display_name: name.trim(), dietary });
      d.setFilters({ ...d.filters, dietary });
      Alert.alert('Saved');
    } catch (e) {
      Alert.alert('Could not save', String(e));
    } finally {
      setSaving(false);
    }
  }

  return (
    <Screen>
      <Title sub={session?.user.email}>Me</Title>

      <Section title="Name shown to your groups">
        <TextInput
          value={name}
          onChangeText={setName}
          placeholder="Your name"
          placeholderTextColor={t.textSecondary}
          style={{
            borderWidth: 1,
            borderColor: t.border,
            backgroundColor: t.backgroundElement,
            color: t.text,
            borderRadius: 14,
            paddingHorizontal: Spacing.three,
            paddingVertical: 12,
            fontSize: 16,
          }}
        />
      </Section>

      <Section title="Always filter for">
        <Row wrap gap={6}>
          {DIETS.map((dt) => (
            <Chip
              key={dt}
              label={DIET_LABELS[dt]}
              selected={dietary.includes(dt)}
              onPress={() => setDietary((cur) => (cur.includes(dt) ? cur.filter((x) => x !== dt) : [...cur, dt]))}
            />
          ))}
        </Row>
      </Section>

      <Button label="Save" onPress={save} loading={saving} />

      <Card onPress={() => router.push('/history')}>
        <Row>
          <View style={{ flex: 1 }}>
            <ThemedText type="smallBold">Your history</ThemedText>
            <ThemedText themeColor="textSecondary">
              {d.history.length} places · {d.visits.length} visits · {d.favorites.size} favorites
            </ThemedText>
          </View>
          <Ionicons name="chevron-forward" size={20} color={t.textSecondary} />
        </Row>
      </Card>

      <LinkCard icon="restaurant" title="Your taste" body="What Mo knows you like" onPress={() => router.push('/taste')} />
      {plus.available || plus.isPlus ? (
        <LinkCard icon="star" title={plus.isPlus ? 'Eeny Meeny Plus: on' : 'Go Plus'} body={plus.isPlus ? 'Thanks for the support!' : 'No ads, unlimited groups, events a month out'} onPress={() => router.push('/plus')} />
      ) : null}
      <LinkCard icon="help-buoy" title="Help & feedback" body="FAQ, questions, comments and concerns" onPress={() => router.push('/help')} />

      <Row wrap gap={6}>
        <Chip label="Privacy" onPress={() => Linking.openURL(LINKS.privacy)} />
        <Chip label="Terms" onPress={() => Linking.openURL(LINKS.terms)} />
        <Chip
          label="Ad choices"
          onPress={() => showAdPrivacyOptions().then((shown) => !shown && Alert.alert('Ad choices', 'No ad privacy settings apply where you are.'))}
        />
      </Row>

      <Button label="Sign out" variant="secondary" icon="log-out-outline" onPress={() => supabase.auth.signOut()} />
      <Button
        label="Delete account"
        variant="danger"
        icon="trash-outline"
        onPress={() =>
          Alert.alert(
            'Delete your account?',
            'This permanently deletes your profile, history, favorites, friends, invites and the groups you created. It can’t be undone. (A Plus subscription has to be cancelled in your app store.)',
            [
              { text: 'Cancel', style: 'cancel' },
              {
                text: 'Delete forever',
                style: 'destructive',
                onPress: () => deleteMyAccount().catch((e) => Alert.alert('Could not delete', String(e))),
              },
            ],
          )
        }
      />
    </Screen>
  );
}

function LinkCard({ icon, title, body, onPress }: { icon: 'restaurant' | 'star' | 'help-buoy'; title: string; body: string; onPress: () => void }) {
  const t = useTheme();
  return (
    <Card onPress={onPress}>
      <Row>
        <Ionicons name={icon} size={22} color={t.accentInk} />
        <View style={{ flex: 1 }}>
          <ThemedText type="smallBold">{title}</ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {body}
          </ThemedText>
        </View>
        <Ionicons name="chevron-forward" size={20} color={t.textSecondary} />
      </Row>
    </Card>
  );
}
