import { activityInfo } from './activities';
import type { Kind, Party, Period, Place } from './types';

const FOOD_BY_LEVEL: Record<number, number> = { 0: 0, 1: 15, 2: 30, 3: 55, 4: 90 };

export type Cost = { perPerson: number; known: boolean };

/** Rough cost per person. Google's price range wins when it has one. */
const FOODISH = (t: string) => t === 'restaurant' || t === 'food' || t === 'bar' || t === 'cafe' || t.endsWith('_restaurant');

export function costPerPerson(p: Place, kind: Kind): Cost {
  // an activity inside a restaurant/bar: Google's price range is the menu, not the activity
  const menuPrice = kind === 'fun' && !p.event && p.group !== 'nightlife' && p.types.some(FOODISH);
  if (!menuPrice && (p.priceMin != null || p.priceMax != null)) {
    const lo = p.priceMin ?? p.priceMax!;
    const hi = p.priceMax ?? lo;
    return { perPerson: Math.round((lo + hi) / 2), known: true };
  }
  if (kind === 'food') {
    if (p.priceLevel != null) return { perPerson: FOOD_BY_LEVEL[p.priceLevel] ?? 30, known: true };
    return { perPerson: 25, known: false };
  }
  return { perPerson: activityInfo(p).cost, known: false };
}

export function withinBudget(p: Place, kind: Kind, party: Party): boolean {
  if (party.budget == null) return true;
  return costPerPerson(p, kind).perPerson * party.people <= party.budget;
}

export function money(n: number): string {
  return n === 0 ? 'Free' : `$${Math.round(n)}`;
}

/** "~$18/person" for display; marks estimates with ~. */
export function costLabel(p: Place, kind: Kind): string {
  const c = costPerPerson(p, kind);
  if (c.perPerson === 0) return c.known ? 'Free' : 'Usually free';
  return `${c.known ? '' : '~'}$${c.perPerson}/person`;
}

const WEEK = 7 * 24 * 60;
const toMin = (d: { day: number; hour: number; minute: number }) => d.day * 1440 + d.hour * 60 + d.minute;

/**
 * Is the place open for the whole window [start, start + minutes)?
 * null = we don't know (no hours from Google). Uses the phone's clock, so assumes same time zone.
 */
export function isOpenAt(periods: Period[] | null | undefined, start: Date, minutes = 0): boolean | null {
  if (!periods?.length) return null;
  // open 24/7: one period, no close
  if (periods.some((p) => !p.close)) return true;
  const s = start.getDay() * 1440 + start.getHours() * 60 + start.getMinutes();
  const e = s + Math.max(minutes, 0);
  for (const p of periods) {
    const o = toMin(p.open);
    let c = toMin(p.close!);
    if (c <= o) c += WEEK; // wraps past Saturday night
    // check the window against this period and the same period a week earlier/later
    for (const shift of [-WEEK, 0, WEEK]) {
      if (s >= o + shift && e <= c + shift) return true;
    }
  }
  return false;
}
