import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { Alert, TextInput, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { Button, Card, Chip, Row, Screen, Section, Title } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { fetchProfile, updateProfile } from '@/lib/api';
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

      <Button label="Sign out" variant="danger" icon="log-out-outline" onPress={() => supabase.auth.signOut()} />
    </Screen>
  );
}
