import { supabase } from './supabase';
import type { CommunityTag, Kind, PlaceHistory, Restaurant, TagSummary, Visit } from './types';
import { mainCuisine } from './cuisines';
import { activityInfo, activityLabel, type Category } from './activities';

// ───────────── Google Places via edge function ─────────────

export async function searchRestaurants(params: {
  lat?: number;
  lng?: number;
  radiusMeters?: number;
  area?: string;
  cuisineType?: string;
}): Promise<Restaurant[]> {
  const { data, error } = await supabase.functions.invoke('places', {
    body: { action: 'search', ...params },
  });
  if (error) throw new Error(await functionError(error));
  if (data?.error) throw new Error(data.error);
  return data.restaurants as Restaurant[];
}

export async function searchActivities(params: {
  lat?: number;
  lng?: number;
  radiusMeters?: number;
  area?: string;
  groups: Category[];
}): Promise<{ activities: Restaurant[]; center: { lat: number; lng: number }; warnings: string[] }> {
  const { groups, ...rest } = params;
  const { data, error } = await supabase.functions.invoke('places', {
    body: {
      action: 'activities',
      ...rest,
      groups: groups.map((g) => ({ id: g.id, types: g.types, queries: g.queries ?? [] })),
    },
  });
  if (error) throw new Error(await functionError(error));
  if (data?.error) throw new Error(data.error);
  if (!Array.isArray(data?.activities)) throw new Error('Update the places function in Supabase (activities not supported yet).');
  return data;
}

/** Concerts, games and shows nearby (Ticketmaster). Empty when the server has no events key. */
export async function searchEvents(params: { lat?: number; lng?: number; radiusMeters?: number; area?: string; days: number }): Promise<Restaurant[]> {
  const { days, ...rest } = params;
  const from = new Date();
  const { data, error } = await supabase.functions.invoke('places', {
    body: { action: 'events', ...rest, from: from.toISOString(), to: new Date(from.getTime() + days * 86_400_000).toISOString() },
  });
  if (error || data?.error || !Array.isArray(data?.events)) return [];
  return data.events as Restaurant[];
}

/** Turn supabase-js function errors into the server's own message (e.g. the daily limit). */
export async function functionError(e: unknown): Promise<string> {
  // FunctionsHttpError carries the Response in .context
  const ctx = (e as { context?: Response })?.context;
  if (ctx && typeof ctx.json === 'function') {
    try {
      const body = await ctx.clone().json();
      if (body?.error) return body.error;
    } catch {}
  }
  return e instanceof Error ? e.message : String(e);
}

/** Food vs fun for a stored visit or place, from its Google types. */
export function kindOf(types: string[], primary?: string | null): Kind {
  const food = (t: string) => t === 'restaurant' || t === 'food' || t === 'cafe' || t === 'meal_takeaway' || t.endsWith('_restaurant');
  if (primary && food(primary)) return 'food';
  return types.some(food) && !types.includes('night_club') && !types.includes('bowling_alley') ? 'food' : 'fun';
}

/** Food vs fun for a rolled-up history entry (activities store their activity key in `cuisine`). */
export function historyKind(h: { cuisine: string | null; types: string[] }): Kind {
  return activityLabel(h.cuisine) ? 'fun' : kindOf(h.types, h.cuisine);
}

const photoCache = new Map<string, string>();
export async function getPhotoUri(photoName: string): Promise<string | null> {
  if (photoCache.has(photoName)) return photoCache.get(photoName)!;
  const { data, error } = await supabase.functions.invoke('places', {
    body: { action: 'photo', photoName },
  });
  if (error || !data?.photoUri) return null;
  photoCache.set(photoName, data.photoUri);
  return data.photoUri;
}

// ───────────── visits & favorites ─────────────

export async function logVisit(r: Restaurant, rating?: number | null, kind: Kind = kindOf(r.types, r.primaryType)) {
  const { error } = await supabase.from('visits').insert({
    place_id: r.id,
    name: r.name,
    // food: main cuisine type; fun: the activity key (e.g. bowling_alley, "escape room")
    cuisine: kind === 'food' ? mainCuisine(r.types, r.primaryType) : activityInfo(r).key,
    types: r.types,
    price_level: r.priceLevel,
    lat: r.lat,
    lng: r.lng,
    address: r.address,
    rating: rating ?? null,
  });
  if (error) throw error;
}

export async function rateVisit(id: string, rating: number) {
  const { error } = await supabase.from('visits').update({ rating }).eq('id', id);
  if (error) throw error;
}

export async function deleteVisit(id: string) {
  const { error } = await supabase.from('visits').delete().eq('id', id);
  if (error) throw error;
}

export async function fetchVisits(): Promise<Visit[]> {
  const { data, error } = await supabase
    .from('visits')
    .select('*')
    .order('visited_at', { ascending: false })
    .limit(1000);
  if (error) throw error;
  return data as Visit[];
}

export async function fetchFavorites(): Promise<Set<string>> {
  const { data, error } = await supabase.from('favorites').select('place_id');
  if (error) throw error;
  return new Set(data.map((f) => f.place_id as string));
}

export async function setFavorite(placeId: string, on: boolean) {
  const q = on
    ? supabase.from('favorites').upsert({ place_id: placeId })
    : supabase.from('favorites').delete().eq('place_id', placeId);
  const { error } = await q;
  if (error) throw error;
}

export function rollUpHistory(visits: Visit[], favorites: Set<string>): PlaceHistory[] {
  const map = new Map<string, PlaceHistory & { ratings: number[] }>();
  for (const v of visits) {
    const h = map.get(v.place_id);
    if (!h) {
      map.set(v.place_id, {
        place_id: v.place_id,
        name: v.name,
        cuisine: v.cuisine,
        types: v.types ?? [],
        price_level: v.price_level,
        lat: v.lat,
        lng: v.lng,
        address: v.address,
        count: 1,
        avgRating: null,
        lastVisited: v.visited_at,
        favorite: favorites.has(v.place_id),
        ratings: v.rating ? [v.rating] : [],
      });
    } else {
      h.count++;
      if (v.rating) h.ratings.push(v.rating);
      if (v.visited_at > h.lastVisited) h.lastVisited = v.visited_at;
    }
  }
  return [...map.values()].map(({ ratings, ...h }) => ({
    ...h,
    avgRating: ratings.length ? ratings.reduce((a, b) => a + b, 0) / ratings.length : null,
  }));
}

// ───────────── community tags (DoorDash / dietary) ─────────────

export async function fetchTagSummary(placeIds: string[]): Promise<TagSummary> {
  if (!placeIds.length) return {};
  const out: TagSummary = {};
  // chunk to keep URLs short
  for (let i = 0; i < placeIds.length; i += 100) {
    const { data, error } = await supabase
      .from('place_tag_summary')
      .select('place_id, tag, yes, no')
      .in('place_id', placeIds.slice(i, i + 100));
    if (error) throw error;
    for (const row of data) {
      (out[row.place_id] ??= {})[row.tag as CommunityTag] = { yes: row.yes, no: row.no };
    }
  }
  return out;
}

export async function voteTag(placeId: string, tag: CommunityTag, value: boolean | null) {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('Not signed in');
  const q =
    value === null
      ? supabase.from('place_tags').delete().match({ place_id: placeId, tag, user_id: u.user.id })
      : supabase.from('place_tags').upsert({ place_id: placeId, tag, value, updated_at: new Date().toISOString() });
  const { error } = await q;
  if (error) throw error;
}

export async function fetchMyTags(placeId: string): Promise<Partial<Record<CommunityTag, boolean>>> {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return {};
  const { data, error } = await supabase
    .from('place_tags')
    .select('tag, value')
    .match({ place_id: placeId, user_id: u.user.id });
  if (error) throw error;
  return Object.fromEntries(data.map((t) => [t.tag, t.value]));
}

// ───────────── profile ─────────────

export async function fetchProfile() {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data, error } = await supabase.from('profiles').select('id, display_name, dietary, liked_cuisines, liked_activities, onboarded').eq('id', u.user.id).single();
  if (error) throw error;
  return data as Profile;
}

export type Profile = {
  id: string;
  display_name: string | null;
  dietary: string[];
  liked_cuisines?: string[];
  liked_activities?: string[];
  onboarded?: boolean;
};

export async function updateProfile(patch: Partial<Omit<Profile, 'id'>>) {
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) throw new Error('Not signed in');
  const { error } = await supabase.from('profiles').update(patch).eq('id', u.user.id);
  if (error) throw error;
}

// ───────────── account ─────────────

/** Permanently deletes the signed-in user and everything they own (cascades in the database). */
export async function deleteMyAccount() {
  const { error } = await supabase.rpc('delete_my_account');
  if (error) throw error;
  await supabase.auth.signOut({ scope: 'local' });
}
