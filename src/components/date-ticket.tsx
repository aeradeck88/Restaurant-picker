import type { ComponentRef, Ref } from 'react';
import { View } from 'react-native';

import { Brand, Display } from '@/constants/theme';
import { activityInfo } from '@/lib/activities';
import { cuisineLabel, mainCuisine } from '@/lib/cuisines';
import { formatTime, type Plan } from '@/lib/planner';
import type { Party } from '@/lib/types';
import { Mo } from './mo';
import { ThemedText } from './themed-text';

const INK = '#24160D';

/** A shareable "ticket" picture of a date plan. Fixed colors so it looks the same in dark mode. */
export type TicketRef = ComponentRef<typeof View>;

export function DateTicket({ plan, party, ref }: { plan: Plan; party: Party; ref?: Ref<TicketRef> }) {
  const day = plan.steps[0].start.toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
  return (
    <View ref={ref} collapsable={false} style={{ backgroundColor: Brand.cream, borderRadius: 20, padding: 20, gap: 14, borderWidth: 3, borderColor: Brand.acorn }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <Mo pose="tickets" size={72} decorative />
        <View style={{ flex: 1 }}>
          <ThemedText style={{ fontFamily: Display.extraBold, fontSize: 26, lineHeight: 30, color: Brand.bark }}>Date night</ThemedText>
          <ThemedText style={{ color: INK, fontWeight: '700' }}>{day}</ThemedText>
        </View>
      </View>
      <View style={{ borderTopWidth: 2, borderStyle: 'dashed', borderColor: Brand.fur }} />
      {plan.steps.map((s) => (
        <View key={s.role} style={{ flexDirection: 'row', gap: 12 }}>
          <ThemedText style={{ width: 72, fontWeight: '800', color: Brand.fur }}>{formatTime(s.start)}</ThemedText>
          <View style={{ flex: 1 }}>
            <ThemedText style={{ fontWeight: '800', fontSize: 17, color: INK }} numberOfLines={2}>
              {s.place.name}
            </ThemedText>
            <ThemedText style={{ color: '#5c4636', fontSize: 13 }} numberOfLines={1}>
              {s.role === 'dinner' ? cuisineLabel(mainCuisine(s.place.types, s.place.primaryType)) : activityInfo(s.place).label} · {s.place.address.split(',')[0]}
            </ThemedText>
          </View>
        </View>
      ))}
      <View style={{ borderTopWidth: 2, borderStyle: 'dashed', borderColor: Brand.fur }} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <ThemedText style={{ color: INK }}>
          Admit {party.people} · ~${Math.round(plan.total)}
        </ThemedText>
        <ThemedText style={{ color: Brand.fur, fontWeight: '800' }}>Eeny Meeny</ThemedText>
      </View>
    </View>
  );
}
