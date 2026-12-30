import { activityInfo } from './activities';
import { costPerPerson, isOpenAt } from './cost';
import { distanceMiles } from './filters';
import { quality } from './picker';
import type { Party, PlaceHistory, Restaurant } from './types';

export type Order = 'dinner-first' | 'activity-first';

export type Step = { role: 'dinner' | 'activity'; place: Restaurant; start: Date; end: Date; perPerson: number; hoursKnown: boolean };

export type Plan = {
  dinner: Restaurant;
  activity: Restaurant;
  steps: [Step, Step];
  miles: number | null;
  travelMin: number;
  total: number;
  costKnown: boolean;
  reason: string;
};

export type PlanRequest = {
  food: Restaurant[];
  fun: Restaurant[];
  history: PlaceHistory[];
  start: Date;
  party: Party;
  order: Order;
  preferNew: boolean;
  /** keep one half fixed while shuffling the other */
  lock?: { dinner?: Restaurant; activity?: Restaurant };
  /** place ids / pair keys already shown, so rerolls change something */
  seen?: Set<string>;
};

export const DINNER_MIN = 75;
const MAX_ACTIVITY_SLOT = 150; // a 5-hour theme park still gets planned as a 2.5h slot

const addMin = (d: Date, m: number) => new Date(d.getTime() + m * 60_000);
const round5 = (m: number) => Math.ceil(m / 5) * 5;

export function activityMinutes(a: Restaurant) {
  return Math.min(activityInfo(a).minutes, MAX_ACTIVITY_SLOT);
}

export function travelMinutes(miles: number | null) {
  return miles == null ? 20 : round5(10 + miles * 3);
}

export function buildSteps(dinner: Restaurant, activity: Restaurant, start: Date, order: Order): { steps: [Step, Step]; miles: number | null; travelMin: number } {
  const miles =
    dinner.lat != null && dinner.lng != null && activity.lat != null && activity.lng != null
      ? distanceMiles(dinner.lat, dinner.lng, activity.lat, activity.lng)
      : null;
  const travelMin = travelMinutes(miles);
  const actMin = activityMinutes(activity);
  const first = order === 'dinner-first' ? { role: 'dinner' as const, place: dinner, min: DINNER_MIN } : { role: 'activity' as const, place: activity, min: actMin };
  const second = order === 'dinner-first' ? { role: 'activity' as const, place: activity, min: actMin } : { role: 'dinner' as const, place: dinner, min: DINNER_MIN };
  const s1 = start;
  const e1 = addMin(s1, first.min);
  const s2 = addMin(e1, travelMin);
  const e2 = addMin(s2, second.min);
  const step = (x: typeof first, s: Date, e: Date): Step => ({
    role: x.role,
    place: x.place,
    start: s,
    end: e,
    perPerson: costPerPerson(x.place, x.role === 'dinner' ? 'food' : 'fun').perPerson,
    hoursKnown: !!x.place.periods?.length,
  });
  return { steps: [step(first, s1, e1), step(second, s2, e2)], miles, travelMin };
}

/** Open long enough? Dinner needs the full meal; an activity needs at least an hour. */
function openFor(step: Step): boolean | null {
  const need = step.role === 'dinner' ? DINNER_MIN : Math.min(60, (step.end.getTime() - step.start.getTime()) / 60_000);
  return isOpenAt(step.place.periods, step.start, need);
}

function weightedPick<T>(items: { item: T; w: number }[]): T | null {
  if (!items.length) return null;
  const total = items.reduce((s, i) => s + Math.max(i.w, 0.0001), 0);
  let r = Math.random() * total;
  for (const i of items) {
    r -= Math.max(i.w, 0.0001);
    if (r <= 0) return i.item;
  }
  return items[items.length - 1].item;
}

export type PlanResult = { plan: Plan | null; error?: string; considered: number };

export function planDate(req: PlanRequest): PlanResult {
  const { party, order, start, preferNew } = req;
  const seen = req.seen ?? new Set<string>();
  const visited = new Map(req.history.map((h) => [h.place_id, h]));

  const dinners = req.lock?.dinner ? [req.lock.dinner] : req.food.filter((r) => (r.rating ?? 4) >= 3.5);
  // ticketed events have fixed start times, so they're picked from Explore, not auto-planned
  const acts = req.lock?.activity ? [req.lock.activity] : req.fun.filter((r) => !r.event);
  if (!dinners.length) return { plan: null, error: 'No restaurants match. Search food or loosen your Food filters.', considered: 0 };
  if (!acts.length) return { plan: null, error: 'No activities match. Search fun or loosen your Fun filters.', considered: 0 };

  const newness = (r: Restaurant) => {
    const h = visited.get(r.id);
    if (preferNew) return h ? 0 : 1;
    if (!h) return 0.5;
    return h.favorite || (h.avgRating ?? 0) >= 4 ? 0.8 : 0.4;
  };

  type Cand = { plan: Plan; score: number; key: string };
  let failed: Record<string, number> = { budget: 0, hours: 0, far: 0 };

  for (const maxMiles of [3, 6, 12]) {
    const cands: Cand[] = [];
    failed = { budget: 0, hours: 0, far: 0 };
    for (const d of dinners) {
      const dCost = costPerPerson(d, 'food');
      for (const a of acts) {
        const aCost = costPerPerson(a, 'fun');
        const total = (dCost.perPerson + aCost.perPerson) * party.people;
        if (party.budget != null && total > party.budget) {
          failed.budget++;
          continue;
        }
        const { steps, miles, travelMin } = buildSteps(d, a, start, order);
        if (miles != null && miles > maxMiles) {
          failed.far++;
          continue;
        }
        const open = steps.map(openFor);
        if (open.includes(false)) {
          failed.hours++;
          continue;
        }
        const key = `${d.id}|${a.id}`;
        const closeness = miles == null ? 0.5 : 1 - miles / maxMiles;
        let score =
          0.35 * quality(d) +
          0.35 * quality(a) +
          0.2 * closeness +
          0.1 * ((newness(d) + newness(a)) / 2) -
          0.08 * open.filter((o) => o === null).length;
        // rerolls: strongly avoid repeats
        if (seen.has(key)) score -= 1;
        if (!req.lock?.dinner && seen.has(d.id)) score -= 0.25;
        if (!req.lock?.activity && seen.has(a.id)) score -= 0.25;

        const bits = [
          open.every((o) => o === true) ? 'both open then' : open.some((o) => o === true) ? 'hours checked where listed' : 'hours not listed — call ahead',
          miles != null ? `${miles < 0.2 ? 'next door' : `${miles.toFixed(1)} mi apart`}` : null,
          party.budget != null ? `${Math.round((total / party.budget) * 100)}% of budget` : null,
        ].filter(Boolean);
        cands.push({
          key,
          score,
          plan: {
            dinner: d,
            activity: a,
            steps,
            miles,
            travelMin,
            total,
            costKnown: dCost.known && aCost.known,
            reason: bits.join(' · '),
          },
        });
      }
    }
    if (cands.length) {
      // rerolls must change something: prefer all-new halves, then a new pair, then anything
      const freshHalves = cands.filter(
        (c) => (req.lock?.dinner || !seen.has(c.plan.dinner.id)) && (req.lock?.activity || !seen.has(c.plan.activity.id)),
      );
      const freshPair = cands.filter((c) => !seen.has(c.key));
      const pool = freshHalves.length ? freshHalves : freshPair.length ? freshPair : cands;
      pool.sort((x, y) => y.score - x.score);
      const top = pool.slice(0, 12);
      const best = top[0].score;
      const chosen = weightedPick(top.map((c) => ({ item: c, w: Math.exp((c.score - best) * 8) })))!;
      return { plan: chosen.plan, considered: cands.length };
    }
  }

  const worst = Object.entries(failed).sort((a, b) => b[1] - a[1])[0]?.[0];
  const why =
    worst === 'budget'
      ? 'Nothing fits the budget. Raise it or try fewer people.'
      : worst === 'hours'
        ? 'Nothing is open at that time. Try an earlier start.'
        : 'Couldn’t find dinner and an activity close together. Widen the search area.';
  return { plan: null, error: why, considered: 0 };
}

export function formatTime(d: Date) {
  return d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function planText(p: Plan, party: Party): string {
  const line = (s: Step) =>
    `${formatTime(s.start)} – ${s.role === 'dinner' ? 'Dinner' : 'Then'}: ${s.place.name}\n${s.place.address}${s.place.mapsUrl ? `\n${s.place.mapsUrl}` : ''}`;
  return [
    `Date night for ${party.people} 🍽️`,
    line(p.steps[0]),
    line(p.steps[1]),
    `Est. ${p.costKnown ? '' : '~'}$${Math.round(p.total)} total`,
  ].join('\n\n');
}
