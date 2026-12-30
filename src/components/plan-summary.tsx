import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, View } from 'react-native';

import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { activityInfo } from '@/lib/activities';
import { cuisineLabel, mainCuisine } from '@/lib/cuisines';
import type { SharedPlan } from '@/lib/groups';
import { remember } from '@/lib/place-cache';
import { formatTime, type Plan } from '@/lib/planner';
import type { Party, Restaurant } from '@/lib/types';
import { ThemedText } from './themed-text';
import { Row } from './ui';

/** Strip a plan down to what other people need to see. */
export function sharePlan(p: Plan, party: Party): SharedPlan {
  return {
    steps: p.steps.map((s) => ({ role: s.role, place: s.place, start: s.start.toISOString(), end: s.end.toISOString(), perPerson: s.perPerson })),
    total: Math.round(p.total),
    people: party.people,
    miles: p.miles,
  };
}

export function planTitle(p: SharedPlan): string {
  return `${p.steps[0].place.name} + ${p.steps[1].place.name}`;
}

export function PlanSummary({ plan }: { plan: SharedPlan }) {
  const t = useTheme();
  const day = new Date(plan.steps[0].start).toLocaleDateString([], { weekday: 'long', month: 'short', day: 'numeric' });
  return (
    <View style={{ gap: Spacing.two }}>
      <ThemedText type="smallBold" style={{ color: t.accentInk }}>
        {day}
      </ThemedText>
      {plan.steps.map((s) => (
        <PlaceLine key={s.role} place={s.place} kind={s.role === 'dinner' ? 'food' : 'fun'} time={formatTime(new Date(s.start))} />
      ))}
      <ThemedText type="small" themeColor="textSecondary">
        About ${plan.total} for {plan.people}
        {plan.miles != null ? ` · ${plan.miles < 0.2 ? 'next door to each other' : `${plan.miles.toFixed(1)} mi apart`}` : ''}
      </ThemedText>
    </View>
  );
}

export function PlaceLine({ place, kind, time }: { place: Restaurant; kind: 'food' | 'fun'; time?: string }) {
  const t = useTheme();
  const what = kind === 'food' ? cuisineLabel(mainCuisine(place.types, place.primaryType)) : activityInfo(place).label;
  return (
    <Pressable
      onPress={() => {
        remember(place);
        router.push({ pathname: '/place/[id]', params: { id: place.id, kind } });
      }}>
      <Row gap={Spacing.three}>
        {time ? (
          <ThemedText type="smallBold" style={{ width: 64 }}>
            {time}
          </ThemedText>
        ) : (
          <Ionicons name={kind === 'food' ? 'restaurant' : 'sparkles'} size={18} color={t.accentInk} />
        )}
        <View style={{ flex: 1 }}>
          <ThemedText type="smallBold" numberOfLines={1}>
            {place.name}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {[what, place.address.split(',')[0]].filter(Boolean).join(' · ')}
          </ThemedText>
        </View>
        <Ionicons name="chevron-forward" size={16} color={t.textSecondary} />
      </Row>
    </Pressable>
  );
}
