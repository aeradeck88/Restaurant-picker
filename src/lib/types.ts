export type Kind = 'food' | 'fun';

/** Google opening-hours period; day 0 = Sunday. A period with no close means open 24h. */
export type Period = {
  open: { day: number; hour: number; minute: number };
  close?: { day: number; hour: number; minute: number };
};

/** Any place we show: a restaurant or an activity. */
export type Restaurant = {
  id: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  primaryType: string | null;
  types: string[];
  priceLevel: number | null; // 0-4
  priceMin?: number | null; // Google price range, per person, local currency
  priceMax?: number | null;
  periods?: Period[] | null;
  rating: number | null;
  ratingCount: number;
  openNow: boolean | null;
  delivery: boolean | null;
  takeout: boolean | null;
  dineIn: boolean | null;
  vegetarian: boolean | null;
  mapsUrl: string | null;
  photoName: string | null;
  /** activities only: the text query that found it (e.g. "escape room") */
  tag?: string | null;
  /** activities only: which category group it came from */
  group?: string | null;
  /** Google requires showing these next to its photos and data */
  photoCredits?: { name: string; uri: string }[];
  attributions?: { name: string; uri: string }[];
  /** ticketed events (Ticketmaster) only */
  event?: EventInfo | null;
};
export type EventInfo = {
  startsAt: string | null; // ISO, UTC
  localDate: string | null; // YYYY-MM-DD at the venue
  localTime: string | null; // HH:MM:SS at the venue
  url: string | null;
  image: string | null;
  segment: string; // Music, Sports, Arts & Theatre, Family...
  genre: string | null;
  venue: string | null;
};
export type Place = Restaurant;

export type DietTag = 'vegetarian' | 'vegan' | 'gluten_free' | 'halal' | 'kosher' | 'dairy_free' | 'nut_free';
export type CommunityTag = Exclude<DietTag, 'vegetarian'> | 'doordash';

export type TagSummary = Record<string, Partial<Record<CommunityTag, { yes: number; no: number }>>>;

export type Filters = {
  cuisines: string[]; // Google types, empty = any
  prices: number[]; // 1-4, empty = any
  includeUnknownPrice: boolean;
  openNow: boolean;
  delivery: 'any' | 'delivers' | 'doordash';
  dietary: DietTag[];
  minRating: number; // 0 = any
};

export const DEFAULT_FILTERS: Filters = {
  cuisines: [],
  prices: [],
  includeUnknownPrice: true,
  openNow: false,
  delivery: 'any',
  dietary: [],
  minRating: 0,
};

export type RuleOut = 'dancing' | 'drinking' | 'gambling' | 'physical' | 'kids';
export type Setting = 'any' | 'indoor' | 'outdoor';

export type FunFilters = {
  categories: string[]; // group ids, empty = all
  setting: Setting;
  ruleOut: RuleOut[];
  openNow: boolean;
  minRating: number;
};

export const DEFAULT_FUN_FILTERS: FunFilters = {
  categories: [],
  setting: 'any',
  ruleOut: [],
  openNow: false,
  minRating: 0,
};

/** Shared across food, fun and the date planner. */
export type Party = { people: number; budget: number | null };

export type Visit = {
  id: string;
  place_id: string;
  name: string;
  cuisine: string | null;
  types: string[];
  price_level: number | null;
  lat: number | null;
  lng: number | null;
  address: string | null;
  rating: number | null;
  note: string | null;
  visited_at: string;
};

/** All visits to one place rolled up. */
export type PlaceHistory = {
  place_id: string;
  name: string;
  cuisine: string | null;
  types: string[];
  price_level: number | null;
  lat: number | null;
  lng: number | null;
  address: string | null;
  count: number;
  avgRating: number | null;
  lastVisited: string;
  favorite: boolean;
};

export type PickMode = 'random' | 'new' | 'reliable' | 'discover';
