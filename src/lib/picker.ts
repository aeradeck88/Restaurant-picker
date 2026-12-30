import { activityInfo, activityLabel } from './activities';
import { cuisineLabel, mainCuisine } from './cuisines';
import type { Kind, PickMode, PlaceHistory, Restaurant } from './types';

/** The type that best describes a place: main cuisine for food, activity key for fun. */
export function keyOf(r: Restaurant, kind: Kind): string | null {
  return kind === 'fun' ? activityInfo(r).key : mainCuisine(r.types, r.primaryType);
}
const labelOf = (k: string) => activityLabel(k) ?? cuisineLabel(k);

export type Pick = {
  restaurant: Restaurant;
  reason: string;
};

export type PickResult = { pick: Pick | null; poolSize: number; empty?: string };

const rand = <T,>(arr: T[]) => arr[Math.floor(Math.random() * arr.length)];

function weightedRandom<T>(items: { item: T; w: number }[]): T | null {
  const total = items.reduce((s, i) => s + Math.max(i.w, 0), 0);
  if (total <= 0) return items.length ? items[0].item : null;
  let r = Math.random() * total;
  for (const i of items) {
    r -= Math.max(i.w, 0);
    if (r <= 0) return i.item;
  }
  return items[items.length - 1].item;
}

/** Turn a history entry into a Restaurant shape so every mode returns the same thing. */
export function historyToRestaurant(h: PlaceHistory): Restaurant {
  return {
    id: h.place_id,
    name: h.name,
    address: h.address ?? '',
    lat: h.lat,
    lng: h.lng,
    primaryType: h.cuisine,
    types: h.types,
    priceLevel: h.price_level,
    rating: null,
    ratingCount: 0,
    openNow: null,
    delivery: null,
    takeout: null,
    dineIn: null,
    vegetarian: null,
    mapsUrl: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(h.name)}&query_place_id=${h.place_id}`,
    photoName: null,
  };
}

/** Bayesian-smoothed Google rating mapped to roughly 0..1. */
export function quality(r: Restaurant): number {
  if (r.rating == null) return 0.4;
  const prior = 4.0;
  const m = 25;
  const q = (r.rating * r.ratingCount + prior * m) / (r.ratingCount + m);
  return Math.min(Math.max((q - 3) / 2, 0), 1);
}

export type TasteProfile = {
  cuisine: Record<string, number>; // 0..1
  pricePref: number | null;
  hasHistory: boolean;
};

export function buildTasteProfile(history: PlaceHistory[], seed: string[] = []): TasteProfile {
  const cuisine: Record<string, number> = {};
  // answers from the first-run taste quiz count like one good visit each
  for (const k of seed) cuisine[k] = (cuisine[k] ?? 0) + 1;
  let priceSum = 0;
  let priceW = 0;
  for (const h of history) {
    const liked = h.avgRating == null ? 0.5 : h.avgRating - 3; // 1★ → -2, 5★ → +2
    const w = liked + 0.3 * Math.min(h.count, 5) + (h.favorite ? 1 : 0);
    const main = h.cuisine ?? mainCuisine(h.types);
    if (main) cuisine[main] = (cuisine[main] ?? 0) + w;
    for (const t of h.types) {
      if (t !== main && t.endsWith('_restaurant')) cuisine[t] = (cuisine[t] ?? 0) + 0.3 * w;
    }
    if (h.price_level != null && w > 0) {
      priceSum += h.price_level * w;
      priceW += w;
    }
  }
  const max = Math.max(0, ...Object.values(cuisine));
  if (max > 0) for (const k of Object.keys(cuisine)) cuisine[k] = Math.max(cuisine[k] / max, -1);
  return { cuisine, pricePref: priceW ? priceSum / priceW : null, hasHistory: history.length > 0 || seed.length > 0 };
}

export function discoverScore(r: Restaurant, taste: TasteProfile, kind: Kind = 'food'): { score: number; why: string } {
  const main = keyOf(r, kind);
  let affinity = 0;
  let because: string | null = null;
  for (const t of [main, ...r.types]) {
    if (!t) continue;
    const a = taste.cuisine[t] ?? 0;
    if (a > affinity) {
      affinity = a;
      because = t;
    }
  }
  const priceFit =
    taste.pricePref == null || r.priceLevel == null ? 0.5 : 1 - Math.abs(r.priceLevel - taste.pricePref) / 3;
  const q = quality(r);
  const score = 0.55 * affinity + 0.2 * priceFit + 0.25 * q;

  const bits: string[] = [];
  if (because && affinity > 0.3) bits.push(`you like ${labelOf(because)}`);
  if (q > 0.7) bits.push(`rated ${r.rating?.toFixed(1)}★`);
  if (priceFit > 0.85 && r.priceLevel != null) bits.push('your usual price range');
  return { score, why: bits.length ? `New to you — ${bits.join(', ')}` : 'New to you' };
}

/** History entries that count as "old reliable". */
export function reliablePlaces(history: PlaceHistory[]): PlaceHistory[] {
  return history.filter((h) => h.favorite || (h.avgRating ?? 0) >= 4 || (h.count >= 2 && (h.avgRating ?? 3) >= 3));
}

export function pick(
  mode: PickMode,
  filtered: Restaurant[],
  history: PlaceHistory[],
  /** does a past place still fit the current filters? (for "old reliable") */
  historyMatches: (h: PlaceHistory) => boolean = () => true,
  exclude: Set<string> = new Set(),
  kind: Kind = 'food',
  seed: string[] = [],
): PickResult {
  const visited = new Set(history.map((h) => h.place_id));
  const pool = filtered.filter((r) => !exclude.has(r.id));

  switch (mode) {
    case 'random': {
      if (!pool.length) return { pick: null, poolSize: 0, empty: 'Nothing matches your filters.' };
      const r = rand(pool);
      return { pick: { restaurant: r, reason: visited.has(r.id) ? 'Pure luck — you’ve been here' : 'Pure luck' }, poolSize: pool.length };
    }

    case 'new': {
      const fresh = pool.filter((r) => !visited.has(r.id));
      if (!fresh.length) return { pick: null, poolSize: 0, empty: 'You’ve been everywhere that matches. Widen the filters or area.' };
      const r = weightedRandom(fresh.map((x) => ({ item: x, w: 0.3 + quality(x) })))!;
      return { pick: { restaurant: r, reason: 'Somewhere you haven’t been' }, poolSize: fresh.length };
    }

    case 'reliable': {
      const nearby = new Map(filtered.map((r) => [r.id, r]));
      const options = reliablePlaces(history).filter((h) => historyMatches(h) && !exclude.has(h.place_id));
      if (!options.length) {
        const any = reliablePlaces(history).length > 0;
        return {
          pick: null,
          poolSize: 0,
          empty: any
            ? 'That’s all your go-tos for these filters.'
            : 'No go-to spots yet. Log visits and rate them 4★+ or favorite them.',
        };
      }
      const h = weightedRandom(
        options.map((o) => ({ item: o, w: 1 + (o.avgRating ?? 3) - 3 + Math.min(o.count, 5) * 0.4 + (o.favorite ? 1.5 : 0) })),
      )!;
      const r = nearby.get(h.place_id) ?? historyToRestaurant(h);
      const reason = h.favorite
        ? `A favorite — been ${h.count}×`
        : `Old reliable — been ${h.count}×${h.avgRating ? `, you rate it ${h.avgRating.toFixed(1)}★` : ''}`;
      return { pick: { restaurant: r, reason }, poolSize: options.length };
    }

    case 'discover': {
      const fresh = pool.filter((r) => !visited.has(r.id));
      if (!fresh.length) return { pick: null, poolSize: 0, empty: 'Nothing new matches. Widen the filters or area.' };
      const taste = buildTasteProfile(history, seed);
      const scored = fresh
        .map((r) => ({ r, ...discoverScore(r, taste, kind) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 8); // sample from the top so rerolls vary
      const top = weightedRandom(scored.map((s) => ({ item: s, w: s.score ** 2 + 0.01 })))!;
      const reason = taste.hasHistory ? top.why : 'Top-rated and new to you (log visits to personalize)';
      return { pick: { restaurant: top.r, reason }, poolSize: fresh.length };
    }
  }
}
