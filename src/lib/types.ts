export type Restaurant = {
  id: string;
  name: string;
  address: string;
  lat: number | null;
  lng: number | null;
  primaryType: string | null;
  types: string[];
  priceLevel: number | null; // 0-4
  rating: number | null;
  ratingCount: number;
  openNow: boolean | null;
  delivery: boolean | null;
  takeout: boolean | null;
  dineIn: boolean | null;
  vegetarian: boolean | null;
  mapsUrl: string | null;
  photoName: string | null;
};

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
