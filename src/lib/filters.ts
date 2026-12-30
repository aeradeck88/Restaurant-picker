import { matchesFun } from './activities';
import { withinBudget } from './cost';
import type { CommunityTag, Filters, FunFilters, Party, Restaurant, TagSummary } from './types';

/** True when the community leans "yes" on a tag for this place. */
export function tagYes(tags: TagSummary, placeId: string, tag: CommunityTag): boolean {
  const t = tags[placeId]?.[tag];
  return !!t && t.yes > 0 && t.yes > t.no;
}

function matchesDiet(r: Restaurant, tags: TagSummary, diet: Filters['dietary'][number]): boolean {
  const veganType = r.types.includes('vegan_restaurant');
  switch (diet) {
    case 'vegetarian':
      return r.vegetarian === true || veganType || r.types.includes('vegetarian_restaurant') || tagYes(tags, r.id, 'vegan');
    case 'vegan':
      return veganType || tagYes(tags, r.id, 'vegan');
    default:
      return tagYes(tags, r.id, diet);
  }
}

export function applyFunFilters(list: Restaurant[], f: FunFilters, party: Party): Restaurant[] {
  return list.filter((p) => matchesFun(p, f) && withinBudget(p, 'fun', party));
}

export function activeFunFilterCount(f: FunFilters, party: Party): number {
  return (
    (f.categories.length ? 1 : 0) +
    (f.setting !== 'any' ? 1 : 0) +
    f.ruleOut.length +
    (f.openNow ? 1 : 0) +
    (f.minRating ? 1 : 0) +
    (party.budget != null ? 1 : 0)
  );
}

export function applyFilters(list: Restaurant[], f: Filters, tags: TagSummary, party?: Party): Restaurant[] {
  return list.filter((r) => {
    if (party && !withinBudget(r, 'food', party)) return false;
    if (f.cuisines.length && !f.cuisines.some((c) => r.types.includes(c) || r.primaryType === c)) return false;
    if (f.prices.length) {
      if (r.priceLevel == null) {
        if (!f.includeUnknownPrice) return false;
      } else if (!f.prices.includes(Math.max(1, r.priceLevel))) return false;
    }
    if (f.openNow && r.openNow === false) return false;
    if (f.minRating && (r.rating ?? 0) < f.minRating) return false;
    if (f.delivery === 'delivers' && r.delivery !== true) return false;
    if (f.delivery === 'doordash' && !tagYes(tags, r.id, 'doordash')) return false;
    for (const d of f.dietary) if (!matchesDiet(r, tags, d)) return false;
    return true;
  });
}

export function activeFilterCount(f: Filters, party?: Party): number {
  return (
    (party?.budget != null ? 1 : 0) +
    (f.cuisines.length ? 1 : 0) +
    (f.prices.length ? 1 : 0) +
    (f.openNow ? 1 : 0) +
    (f.delivery !== 'any' ? 1 : 0) +
    f.dietary.length +
    (f.minRating ? 1 : 0)
  );
}

export function distanceMiles(aLat: number, aLng: number, bLat: number, bLng: number): number {
  const R = 3958.8;
  const dLat = ((bLat - aLat) * Math.PI) / 180;
  const dLng = ((bLng - aLng) * Math.PI) / 180;
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((aLat * Math.PI) / 180) * Math.cos((bLat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(s));
}
