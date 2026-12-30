import type { IconName } from '@/components/ui';
import type { FunFilters, Place, RuleOut } from './types';

/**
 * Activity categories. Each one is one Nearby Search (types) plus optional Text Searches (queries)
 * on the server, so the list here can change without redeploying the function.
 */
export type Category = { id: string; label: string; icon: IconName; types: string[]; queries?: string[] };

export const CATEGORIES: Category[] = [
  {
    id: 'games',
    label: 'Games',
    icon: 'game-controller',
    types: ['bowling_alley', 'video_arcade', 'amusement_center', 'go_karting_venue', 'paintball_center', 'karaoke'],
    queries: ['escape room', 'mini golf'],
  },
  {
    id: 'shows',
    label: 'Shows & movies',
    icon: 'film',
    types: ['movie_theater', 'comedy_club', 'performing_arts_theater', 'concert_hall', 'live_music_venue', 'opera_house', 'amphitheatre', 'philharmonic_hall'],
  },
  {
    id: 'culture',
    label: 'Museums & sights',
    icon: 'color-palette',
    types: ['museum', 'art_gallery', 'planetarium', 'aquarium', 'historical_landmark', 'cultural_center', 'observation_deck'],
  },
  {
    id: 'outdoors',
    label: 'Outdoors',
    icon: 'leaf',
    types: ['park', 'hiking_area', 'botanical_garden', 'garden', 'state_park', 'national_park', 'zoo', 'wildlife_park', 'marina', 'picnic_ground'],
  },
  {
    id: 'thrills',
    label: 'Thrills',
    icon: 'rocket',
    types: ['amusement_park', 'water_park', 'roller_coaster', 'ferris_wheel', 'off_roading_area', 'adventure_sports_center'],
  },
  {
    id: 'active',
    label: 'Active',
    icon: 'bicycle',
    types: ['ice_skating_rink', 'golf_course', 'ski_resort', 'skateboard_park'],
    queries: ['climbing gym', 'trampoline park'],
  },
  {
    // ticketed events come from Ticketmaster, not Places (see searchEvents)
    id: 'events',
    label: 'Events',
    icon: 'ticket',
    types: [],
  },
  {
    id: 'nightlife',
    label: 'Drinks & nightlife',
    icon: 'wine',
    types: ['bar', 'pub', 'wine_bar', 'night_club', 'dance_hall', 'casino'],
  },
];

/**
 * Text searches ("mini golf", "escape room"...) also return places that merely mention the words
 * (a liquor store, a bar that sponsors a league). Keep a text-search hit only if its name or Google
 * types actually look like the activity, and never keep shops or services.
 */
const QUERY_MATCH: Record<string, { name: RegExp; types: string[] }> = {
  'escape room': { name: /escape|puzzle room|breakout|locked/i, types: ['escape_room'] },
  'mini golf': { name: /mini ?golf|miniature golf|putt|golf ?land|fun ?center|adventure golf/i, types: ['miniature_golf_course', 'amusement_center'] },
  'climbing gym': { name: /climb|boulder|rock ?gym|crag|vertical/i, types: ['climbing_gym'] },
  'trampoline park': { name: /trampoline|jump|bounce|sky ?zone|altitude|urban air|launch|flight/i, types: ['trampoline_park', 'amusement_center'] },
};

const NOT_ACTIVITIES = new Set([
  'liquor_store', 'grocery_store', 'supermarket', 'convenience_store', 'gas_station', 'store', 'shopping_mall',
  'department_store', 'pharmacy', 'drugstore', 'hardware_store', 'home_goods_store', 'sporting_goods_store',
  'clothing_store', 'car_dealer', 'car_repair', 'lodging', 'hotel', 'motel', 'real_estate_agency', 'insurance_agency',
  'bank', 'atm', 'school', 'primary_school', 'secondary_school', 'church', 'place_of_worship', 'doctor', 'dentist',
]);

const FOOD_PRIMARY = (t: string | null) => !!t && (t === 'restaurant' || t === 'food' || t === 'cafe' || t.endsWith('_restaurant') || t === 'steak_house' || t === 'meal_takeaway');

/**
 * Trust what Google says a place IS over the search term that found it:
 * a museum found by "mini golf" is a museum, so label and file it as one.
 */
export function normalizeActivity(p: Place): Place {
  if (p.tag && p.primaryType && INFO[p.primaryType]) {
    return { ...p, tag: null, group: groupOfKey(p.primaryType) ?? p.group };
  }
  return p;
}

/** Drop search results that aren't really things to do. */
export function isRealActivity(p: Place): boolean {
  if (p.primaryType && NOT_ACTIVITIES.has(p.primaryType)) return false;
  // "Drinks & nightlife" should be bars, not restaurants that happen to serve drinks
  if (p.group === 'nightlife' && FOOD_PRIMARY(p.primaryType)) return false;
  if (!p.tag) return true; // came from a typed Nearby Search: Google already filtered by type
  if (p.types.some((t) => NOT_ACTIVITIES.has(t)) && !p.types.includes('amusement_center')) return false;
  const rule = QUERY_MATCH[p.tag];
  if (!rule) return true;
  return rule.name.test(p.name) || p.types.some((t) => rule.types.includes(t));
}

export const CATEGORY_BY_ID = Object.fromEntries(CATEGORIES.map((c) => [c.id, c]));

type Info = {
  label: string;
  cost: number; // rough $ per person
  setting: 'indoor' | 'outdoor' | 'mixed';
  minutes: number; // typical visit length
  tags?: RuleOut[];
};

// Keyed by Google type, or by the text query that found the place.
const INFO: Record<string, Info> = {
  // games
  bowling_alley: { label: 'Bowling', cost: 18, setting: 'indoor', minutes: 90 },
  video_arcade: { label: 'Arcade', cost: 20, setting: 'indoor', minutes: 90 },
  amusement_center: { label: 'Fun center', cost: 25, setting: 'indoor', minutes: 120, tags: ['kids'] },
  go_karting_venue: { label: 'Go-karts', cost: 30, setting: 'mixed', minutes: 60 },
  paintball_center: { label: 'Paintball', cost: 45, setting: 'outdoor', minutes: 150, tags: ['physical'] },
  karaoke: { label: 'Karaoke', cost: 15, setting: 'indoor', minutes: 120, tags: ['drinking'] },
  'escape room': { label: 'Escape room', cost: 35, setting: 'indoor', minutes: 75 },
  'mini golf': { label: 'Mini golf', cost: 12, setting: 'mixed', minutes: 60 },
  // shows
  movie_theater: { label: 'Movies', cost: 15, setting: 'indoor', minutes: 140 },
  comedy_club: { label: 'Comedy', cost: 25, setting: 'indoor', minutes: 120, tags: ['drinking'] },
  performing_arts_theater: { label: 'Theater', cost: 50, setting: 'indoor', minutes: 150 },
  concert_hall: { label: 'Concert', cost: 50, setting: 'indoor', minutes: 150 },
  live_music_venue: { label: 'Live music', cost: 25, setting: 'indoor', minutes: 150, tags: ['drinking'] },
  opera_house: { label: 'Opera', cost: 70, setting: 'indoor', minutes: 180 },
  amphitheatre: { label: 'Amphitheater', cost: 40, setting: 'outdoor', minutes: 150 },
  philharmonic_hall: { label: 'Symphony', cost: 50, setting: 'indoor', minutes: 150 },
  // culture
  museum: { label: 'Museum', cost: 15, setting: 'indoor', minutes: 120 },
  art_gallery: { label: 'Gallery', cost: 0, setting: 'indoor', minutes: 60 },
  planetarium: { label: 'Planetarium', cost: 12, setting: 'indoor', minutes: 75 },
  aquarium: { label: 'Aquarium', cost: 30, setting: 'indoor', minutes: 120 },
  historical_landmark: { label: 'Landmark', cost: 0, setting: 'mixed', minutes: 45 },
  cultural_center: { label: 'Cultural center', cost: 5, setting: 'indoor', minutes: 60 },
  observation_deck: { label: 'Lookout', cost: 20, setting: 'mixed', minutes: 45 },
  // outdoors
  park: { label: 'Park', cost: 0, setting: 'outdoor', minutes: 60 },
  hiking_area: { label: 'Hike', cost: 0, setting: 'outdoor', minutes: 120, tags: ['physical'] },
  botanical_garden: { label: 'Botanical garden', cost: 12, setting: 'outdoor', minutes: 90 },
  garden: { label: 'Garden', cost: 0, setting: 'outdoor', minutes: 45 },
  state_park: { label: 'State park', cost: 10, setting: 'outdoor', minutes: 150 },
  national_park: { label: 'National park', cost: 20, setting: 'outdoor', minutes: 240 },
  zoo: { label: 'Zoo', cost: 25, setting: 'outdoor', minutes: 180 },
  wildlife_park: { label: 'Wildlife park', cost: 20, setting: 'outdoor', minutes: 150 },
  marina: { label: 'Marina', cost: 0, setting: 'outdoor', minutes: 45 },
  picnic_ground: { label: 'Picnic spot', cost: 0, setting: 'outdoor', minutes: 90 },
  // thrills
  amusement_park: { label: 'Theme park', cost: 60, setting: 'outdoor', minutes: 300 },
  water_park: { label: 'Water park', cost: 45, setting: 'outdoor', minutes: 240, tags: ['physical'] },
  roller_coaster: { label: 'Roller coaster', cost: 15, setting: 'outdoor', minutes: 45 },
  ferris_wheel: { label: 'Ferris wheel', cost: 12, setting: 'outdoor', minutes: 30 },
  off_roading_area: { label: 'Off-roading', cost: 50, setting: 'outdoor', minutes: 180 },
  adventure_sports_center: { label: 'Adventure sports', cost: 40, setting: 'mixed', minutes: 120, tags: ['physical'] },
  // active
  ice_skating_rink: { label: 'Ice skating', cost: 15, setting: 'indoor', minutes: 90, tags: ['physical'] },
  golf_course: { label: 'Golf', cost: 50, setting: 'outdoor', minutes: 240, tags: ['physical'] },
  ski_resort: { label: 'Skiing', cost: 120, setting: 'outdoor', minutes: 360, tags: ['physical'] },
  skateboard_park: { label: 'Skate park', cost: 0, setting: 'outdoor', minutes: 60, tags: ['physical'] },
  'climbing gym': { label: 'Climbing', cost: 25, setting: 'indoor', minutes: 120, tags: ['physical'] },
  'trampoline park': { label: 'Trampoline park', cost: 20, setting: 'indoor', minutes: 90, tags: ['physical', 'kids'] },
  // nightlife
  bar: { label: 'Bar', cost: 25, setting: 'indoor', minutes: 90, tags: ['drinking'] },
  pub: { label: 'Pub', cost: 25, setting: 'indoor', minutes: 90, tags: ['drinking'] },
  wine_bar: { label: 'Wine bar', cost: 35, setting: 'indoor', minutes: 90, tags: ['drinking'] },
  night_club: { label: 'Club', cost: 30, setting: 'indoor', minutes: 180, tags: ['drinking', 'dancing'] },
  dance_hall: { label: 'Dancing', cost: 20, setting: 'indoor', minutes: 150, tags: ['dancing'] },
  casino: { label: 'Casino', cost: 50, setting: 'indoor', minutes: 150, tags: ['gambling', 'drinking'] },
};

const FALLBACK: Info = { label: 'Activity', cost: 20, setting: 'mixed', minutes: 90 };

export const RULE_OUTS: { id: RuleOut; label: string }[] = [
  { id: 'dancing', label: 'No dancing' },
  { id: 'drinking', label: 'No bars / drinking' },
  { id: 'gambling', label: 'No gambling' },
  { id: 'physical', label: 'Nothing sweaty' },
  { id: 'kids', label: 'No kid zones' },
];

/** Best catalog entry for a place: the query that found it, then its primary type, then any type. */
export function activityInfo(p: Place): Info & { key: string } {
  if (p.event) {
    const seg = p.event.segment;
    const tags: RuleOut[] = seg === 'Sports' ? [] : seg === 'Music' ? ['drinking'] : [];
    if (/family|kids/i.test(`${seg} ${p.event.genre ?? ''}`)) tags.push('kids');
    const cost = p.priceMin != null ? Math.round((p.priceMin + (p.priceMax ?? p.priceMin)) / 2) : seg === 'Sports' ? 45 : 50;
    return { key: 'event', label: p.event.genre ?? (seg === 'Arts & Theatre' ? 'Show' : seg), cost, setting: 'mixed', minutes: 150, tags };
  }
  for (const k of [p.tag, p.primaryType, ...p.types]) {
    if (k && INFO[k]) return { ...INFO[k], key: k };
  }
  return { ...FALLBACK, key: p.primaryType ?? 'activity' };
}

export function activityLabel(key: string | null | undefined): string | null {
  if (key === 'event') return 'Event';
  return key && INFO[key] ? INFO[key].label : null;
}

/** Groups to send to the server for a set of fun filters. */
export function groupsToSearch(f: FunFilters): Category[] {
  let list = (f.categories.length ? CATEGORIES.filter((c) => f.categories.includes(c.id)) : CATEGORIES).filter((c) => c.types.length || c.queries?.length);
  // skip whole groups the rule-outs would empty anyway (saves API calls)
  if (f.ruleOut.includes('drinking') && !f.categories.includes('nightlife')) list = list.filter((c) => c.id !== 'nightlife');
  if (f.setting === 'indoor' && !f.categories.length) list = list.filter((c) => c.id !== 'outdoors');
  return list;
}

/** Category id for an activity key (Google type or search query). */
export function groupOfKey(key: string): string | null {
  return CATEGORIES.find((c) => c.types.includes(key) || c.queries?.includes(key))?.id ?? null;
}

export function matchesFun(p: Place, f: FunFilters): boolean {
  const info = activityInfo(p);
  const group = p.group ?? groupOfKey(info.key);
  if (f.categories.length && group && !f.categories.includes(group)) return false;
  if (f.setting === 'indoor' && info.setting !== 'indoor') return false;
  if (f.setting === 'outdoor' && info.setting === 'indoor') return false;
  for (const r of f.ruleOut) if (info.tags?.includes(r)) return false;
  if (f.openNow && p.openNow === false) return false;
  if (f.minRating && (p.rating ?? 0) < f.minRating) return false;
  return true;
}
