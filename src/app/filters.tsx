import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Switch, View } from 'react-native';

import { BudgetPicker } from '@/components/budget-picker';
import { ThemedText } from '@/components/themed-text';
import { Button, Chip, Row, Screen, Section } from '@/components/ui';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { CATEGORIES, groupsToSearch, RULE_OUTS } from '@/lib/activities';
import { CUISINES, DIET_LABELS } from '@/lib/cuisines';
import {
  DEFAULT_FILTERS,
  DEFAULT_FUN_FILTERS,
  type DietTag,
  type Filters,
  type FunFilters,
  type Kind,
  type Party,
} from '@/lib/types';
import { useData } from '@/providers/data';

const DIETS: DietTag[] = ['vegetarian', 'vegan', 'gluten_free', 'halal', 'kosher', 'dairy_free', 'nut_free'];
const toggle = <T,>(arr: T[], v: T) => (arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);

export default function FiltersScreen() {
  const { kind = 'food' } = useLocalSearchParams<{ kind?: Kind }>();
  return (
    <>
      <Stack.Screen options={{ title: kind === 'fun' ? 'Fun filters' : 'Food filters' }} />
      {kind === 'fun' ? <FunFiltersScreen /> : <FoodFiltersScreen />}
    </>
  );
}

function FoodFiltersScreen() {
  const t = useTheme();
  const d = useData();
  const [f, setF] = useState<Filters>(d.filters);
  const [party, setParty] = useState<Party>(d.party);
  const set = (patch: Partial<Filters>) => setF((prev) => ({ ...prev, ...patch }));

  function apply() {
    // a single cuisine is searched server-side, so a change there needs a fresh search
    const key = (x: Filters) => (x.cuisines.length === 1 ? x.cuisines[0] : '');
    const needsSearch = key(f) !== key(d.filters) && d.results.length > 0;
    d.setFilters(f);
    d.setParty(party);
    router.back();
    if (needsSearch) d.runSearch({ filters: f });
  }

  return (
    <Screen underHeader>
      <Section title="Cuisine" right={f.cuisines.length ? <Chip label="Any" onPress={() => set({ cuisines: [] })} /> : null}>
        <Row wrap gap={6}>
          {CUISINES.map((c) => (
            <Chip key={c.type} label={c.label} selected={f.cuisines.includes(c.type)} onPress={() => set({ cuisines: toggle(f.cuisines, c.type) })} />
          ))}
        </Row>
      </Section>

      <Section title="Budget">
        <BudgetPicker value={party} onChange={setParty} />
      </Section>

      <Section title="Price">
        <Row wrap gap={6}>
          {[1, 2, 3, 4].map((p) => (
            <Chip key={p} label={'$'.repeat(p)} selected={f.prices.includes(p)} onPress={() => set({ prices: toggle(f.prices, p) })} />
          ))}
        </Row>
        {f.prices.length ? (
          <Toggle label="Include places with no price listed" value={f.includeUnknownPrice} onChange={(v) => set({ includeUnknownPrice: v })} />
        ) : null}
      </Section>

      <Section title="Getting food">
        <Row wrap gap={6}>
          <Chip label="Any" selected={f.delivery === 'any'} onPress={() => set({ delivery: 'any' })} />
          <Chip label="Delivers" icon="bicycle" selected={f.delivery === 'delivers'} onPress={() => set({ delivery: 'delivers' })} />
          <Chip label="On DoorDash" selected={f.delivery === 'doordash'} onPress={() => set({ delivery: 'doordash' })} />
        </Row>
        {f.delivery === 'doordash' ? (
          <ThemedText type="small" themeColor="textSecondary">
            DoorDash doesn’t share its list, so this uses community tags. Tag places on their detail page to build it up.
          </ThemedText>
        ) : null}
        <Toggle label="Open now" value={f.openNow} onChange={(v) => set({ openNow: v })} />
      </Section>

      <Section title="Dietary">
        <Row wrap gap={6}>
          {DIETS.map((dt) => (
            <Chip key={dt} label={DIET_LABELS[dt]} selected={f.dietary.includes(dt)} onPress={() => set({ dietary: toggle(f.dietary, dt) })} />
          ))}
        </Row>
        <ThemedText type="small" themeColor="textSecondary">
          Vegetarian comes from Google. The rest are community-tagged.
        </ThemedText>
      </Section>

      <MinRating value={f.minRating} onChange={(r) => set({ minRating: r })} />

      <View style={{ gap: Spacing.two, marginTop: Spacing.two }}>
        <Button label="Apply" onPress={apply} />
        <Button
          label="Reset"
          variant="ghost"
          onPress={() => {
            setF({ ...DEFAULT_FILTERS });
            setParty({ ...party, budget: null });
          }}
        />
      </View>
      <View style={{ height: 1, backgroundColor: t.border }} />
    </Screen>
  );
}

function FunFiltersScreen() {
  const d = useData();
  const [f, setF] = useState<FunFilters>(d.funFilters);
  const [party, setParty] = useState<Party>(d.party);
  const set = (patch: Partial<FunFilters>) => setF((prev) => ({ ...prev, ...patch }));

  function apply() {
    // categories / rule-outs decide which groups get searched; re-search if that set grew
    const before = new Set(groupsToSearch(d.funFilters).map((g) => g.id));
    const needsSearch = d.funResults.length > 0 && groupsToSearch(f).some((g) => !before.has(g.id));
    d.setFunFilters(f);
    d.setParty(party);
    router.back();
    if (needsSearch) d.runFunSearch({ funFilters: f });
  }

  return (
    <Screen underHeader>
      <Section title="What kind of fun" right={f.categories.length ? <Chip label="Any" onPress={() => set({ categories: [] })} /> : null}>
        <Row wrap gap={6}>
          {CATEGORIES.map((c) => (
            <Chip key={c.id} label={c.label} icon={c.icon} selected={f.categories.includes(c.id)} onPress={() => set({ categories: toggle(f.categories, c.id) })} />
          ))}
        </Row>
      </Section>

      <Section title="Indoor or outdoor">
        <Row wrap gap={6}>
          <Chip label="Either" selected={f.setting === 'any'} onPress={() => set({ setting: 'any' })} />
          <Chip label="Indoor only" icon="home" selected={f.setting === 'indoor'} onPress={() => set({ setting: 'indoor' })} />
          <Chip label="Outdoor" icon="sunny" selected={f.setting === 'outdoor'} onPress={() => set({ setting: 'outdoor' })} />
        </Row>
      </Section>

      <Section title="Rule out">
        <Row wrap gap={6}>
          {RULE_OUTS.map((r) => (
            <Chip key={r.id} label={r.label} icon="close-circle" selected={f.ruleOut.includes(r.id)} onPress={() => set({ ruleOut: toggle(f.ruleOut, r.id) })} />
          ))}
        </Row>
      </Section>

      <Section title="Budget">
        <BudgetPicker value={party} onChange={setParty} />
      </Section>

      <Section title="Timing">
        <Toggle label="Open now" value={f.openNow} onChange={(v) => set({ openNow: v })} />
      </Section>

      <MinRating value={f.minRating} onChange={(r) => set({ minRating: r })} />

      <View style={{ gap: Spacing.two, marginTop: Spacing.two }}>
        <Button label="Apply" onPress={apply} />
        <Button
          label="Reset"
          variant="ghost"
          onPress={() => {
            setF({ ...DEFAULT_FUN_FILTERS });
            setParty({ ...party, budget: null });
          }}
        />
      </View>
    </Screen>
  );
}

function MinRating({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  return (
    <Section title="Minimum rating">
      <Row wrap gap={6}>
        {[0, 3.5, 4, 4.5].map((r) => (
          <Chip key={r} label={r ? `${r}★+` : 'Any'} selected={value === r} onPress={() => onChange(r)} />
        ))}
      </Row>
    </Section>
  );
}

function Toggle({ label, value, onChange }: { label: string; value: boolean; onChange: (v: boolean) => void }) {
  const t = useTheme();
  return (
    <Row>
      <ThemedText style={{ flex: 1 }}>{label}</ThemedText>
      <Switch value={value} onValueChange={onChange} trackColor={{ true: t.accent, false: t.backgroundSelected }} />
    </Row>
  );
}
