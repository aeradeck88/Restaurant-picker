// Supabase Edge Function: proxies Google Places API (New) so the API key stays server-side.
// Deploy:  paste into Edge Functions → places (or `supabase functions deploy places`)
// Secret:  GOOGLE_PLACES_API_KEY
//
// POST body:
//   { action: "search", lat, lng, radiusMeters?, area?, cuisineType?, maxPages? }      restaurants
//   { action: "activities", lat?, lng?, area?, radiusMeters?, groups: [{ id, types[], queries[] }] }
//   { action: "photo", photoName, maxWidthPx? }

const KEY = Deno.env.get('GOOGLE_PLACES_API_KEY') ?? '';
const BASE = 'https://places.googleapis.com/v1';

const PLACE_FIELDS = [
  'id',
  'displayName',
  'formattedAddress',
  'location',
  'primaryType',
  'types',
  'priceLevel',
  'priceRange',
  'rating',
  'userRatingCount',
  'currentOpeningHours.openNow',
  'regularOpeningHours.periods',
  'delivery',
  'takeout',
  'dineIn',
  'servesVegetarianFood',
  'googleMapsUri',
  'photos.name',
];
const MASK = PLACE_FIELDS.map((f) => `places.${f}`).join(',');
const MASK_PAGED = `${MASK},nextPageToken`;

const PRICE: Record<string, number> = {
  PRICE_LEVEL_FREE: 0,
  PRICE_LEVEL_INEXPENSIVE: 1,
  PRICE_LEVEL_MODERATE: 2,
  PRICE_LEVEL_EXPENSIVE: 3,
  PRICE_LEVEL_VERY_EXPENSIVE: 4,
};

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
};

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json' },
  });
}

// square box around a point, used as a hard boundary for Text Search
function box(lat: number, lng: number, meters: number) {
  const dLat = meters / 111_320;
  const dLng = meters / (111_320 * Math.cos((lat * Math.PI) / 180));
  return {
    rectangle: {
      low: { latitude: lat - dLat, longitude: lng - dLng },
      high: { latitude: lat + dLat, longitude: lng + dLng },
    },
  };
}

const money = (m?: { units?: string | number; nanos?: number }) =>
  m ? Number(m.units ?? 0) + (m.nanos ?? 0) / 1e9 : null;

// deno-lint-ignore no-explicit-any
function normalize(p: any, tag: string | null = null) {
  return {
    id: p.id,
    name: p.displayName?.text ?? 'Unknown',
    address: p.formattedAddress ?? '',
    lat: p.location?.latitude ?? null,
    lng: p.location?.longitude ?? null,
    primaryType: p.primaryType ?? null,
    types: p.types ?? [],
    priceLevel: p.priceLevel in PRICE ? PRICE[p.priceLevel] : null,
    priceMin: money(p.priceRange?.startPrice),
    priceMax: money(p.priceRange?.endPrice),
    rating: p.rating ?? null,
    ratingCount: p.userRatingCount ?? 0,
    openNow: p.currentOpeningHours?.openNow ?? null,
    periods: p.regularOpeningHours?.periods ?? null,
    delivery: p.delivery ?? null,
    takeout: p.takeout ?? null,
    dineIn: p.dineIn ?? null,
    vegetarian: p.servesVegetarianFood ?? null,
    mapsUrl: p.googleMapsUri ?? null,
    photoName: p.photos?.[0]?.name ?? null,
    tag,
  };
}
type Place = ReturnType<typeof normalize>;

async function google(path: string, mask: string, body: unknown) {
  const res = await fetch(`${BASE}/${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Goog-Api-Key': KEY, 'X-Goog-FieldMask': mask },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`Places ${res.status}: ${text}`);
  return JSON.parse(text);
}

function dedupe(list: Place[]) {
  const seen = new Set<string>();
  return list.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
}

// ───────────────────────── restaurants ─────────────────────────

async function searchRestaurants(body: {
  lat?: number;
  lng?: number;
  radiusMeters?: number;
  area?: string;
  cuisineType?: string;
  maxPages?: number;
}) {
  const area = body.area?.trim();
  const type = body.cuisineType || 'restaurant';
  const pages = Math.min(Math.max(body.maxPages ?? 3, 1), 3);

  const req: Record<string, unknown> = {
    textQuery: area ? `${type.replace(/_/g, ' ')} in ${area}` : type.replace(/_/g, ' '),
    includedType: type,
    strictTypeFiltering: true,
    pageSize: 20,
  };
  if (!area) {
    if (typeof body.lat !== 'number' || typeof body.lng !== 'number') throw new Error('lat/lng or area required');
    req.locationRestriction = box(body.lat, body.lng, Math.min(body.radiusMeters ?? 8000, 50_000));
  }

  const out: Place[] = [];
  let token: string | undefined;
  for (let i = 0; i < pages; i++) {
    const data = await google('places:searchText', MASK_PAGED, token ? { ...req, pageToken: token } : req);
    for (const p of data.places ?? []) out.push(normalize(p));
    token = data.nextPageToken;
    if (!token) break;
  }
  return dedupe(out);
}

// ───────────────────────── activities ─────────────────────────

type Group = { id: string; types?: string[]; queries?: string[] };

async function geocode(area: string) {
  const data = await google('places:searchText', 'places.location', { textQuery: area, pageSize: 1 });
  const loc = data.places?.[0]?.location;
  if (!loc) throw new Error(`Couldn't find "${area}"`);
  return { lat: loc.latitude as number, lng: loc.longitude as number };
}

async function nearby(types: string[], lat: number, lng: number, radius: number) {
  const data = await google('places:searchNearby', MASK, {
    includedTypes: types,
    maxResultCount: 20,
    locationRestriction: { circle: { center: { latitude: lat, longitude: lng }, radius } },
  });
  return (data.places ?? []) as unknown[];
}

async function searchGroup(g: Group, lat: number, lng: number, radius: number, warnings: string[]) {
  const out: Place[] = [];
  let types = (g.types ?? []).slice(0, 15);
  if (types.length) {
    try {
      for (const p of await nearby(types, lat, lng, radius)) out.push(normalize(p));
    } catch (e) {
      // a type Google doesn't know yet: drop the ones it names and retry once
      const msg = String(e);
      const bad = types.filter((t) => msg.includes(t));
      types = types.filter((t) => !bad.includes(t));
      if (bad.length && types.length) {
        try {
          for (const p of await nearby(types, lat, lng, radius)) out.push(normalize(p));
          warnings.push(`${g.id}: skipped ${bad.join(', ')}`);
        } catch (e2) {
          warnings.push(`${g.id}: ${String(e2).slice(0, 200)}`);
        }
      } else warnings.push(`${g.id}: ${msg.slice(0, 200)}`);
    }
  }
  for (const q of (g.queries ?? []).slice(0, 3)) {
    try {
      const data = await google('places:searchText', MASK, {
        textQuery: q,
        pageSize: 20,
        locationRestriction: box(lat, lng, radius),
      });
      for (const p of data.places ?? []) out.push(normalize(p, q));
    } catch (e) {
      warnings.push(`${g.id} "${q}": ${String(e).slice(0, 200)}`);
    }
  }
  return out.map((p) => ({ ...p, group: g.id }));
}

async function searchActivities(body: {
  lat?: number;
  lng?: number;
  radiusMeters?: number;
  area?: string;
  groups?: Group[];
}) {
  const groups = (body.groups ?? []).slice(0, 8);
  if (!groups.length) throw new Error('groups required');
  const area = body.area?.trim();
  const center = area
    ? await geocode(area)
    : typeof body.lat === 'number' && typeof body.lng === 'number'
      ? { lat: body.lat, lng: body.lng }
      : null;
  if (!center) throw new Error('lat/lng or area required');
  const radius = Math.min(Math.max(body.radiusMeters ?? 8000, 500), 50_000);

  const warnings: string[] = [];
  const lists = await Promise.all(groups.map((g) => searchGroup(g, center.lat, center.lng, radius, warnings)));
  // a place found by a typed search and by a text query: keep the typed hit (it knows what the place is)
  const all = lists.flat().sort((a, b) => Number(!!a.tag) - Number(!!b.tag));
  return { activities: dedupe(all), center, warnings };
}

// ───────────────────────── photos ─────────────────────────

async function photo(photoName: string, maxWidthPx = 800) {
  if (!/^places\/[^/]+\/photos\/[^/]+$/.test(photoName)) throw new Error('bad photoName');
  const url = `${BASE}/${photoName}/media?maxWidthPx=${maxWidthPx}&skipHttpRedirect=true&key=${KEY}`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Photo ${res.status}`);
  const data = await res.json();
  return { photoUri: data.photoUri as string };
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors });
  if (!KEY) return json({ error: 'GOOGLE_PLACES_API_KEY not set' }, 500);
  try {
    const body = await req.json();
    if (body.action === 'photo') return json(await photo(body.photoName, body.maxWidthPx));
    if (body.action === 'activities') return json(await searchActivities(body));
    return json({ restaurants: await searchRestaurants(body) });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
});
