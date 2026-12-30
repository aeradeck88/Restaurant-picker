// Supabase Edge Function: proxies Google Places API (New) and Ticketmaster so API keys stay server-side.
// Deploy:  paste into Edge Functions → places (or `supabase functions deploy places`)
// Secrets: GOOGLE_PLACES_API_KEY (required), TICKETMASTER_API_KEY (optional, enables local events)
//
// POST body:
//   { action: "search", lat, lng, radiusMeters?, area?, cuisineType?, maxPages? }      restaurants
//   { action: "activities", lat?, lng?, area?, radiusMeters?, groups: [{ id, types[], queries[] }] }
//   { action: "events", lat?, lng?, area?, radiusMeters?, from?, to? }                 concerts, shows, games
//   { action: "photo", photoName, maxWidthPx? }

const KEY = Deno.env.get('GOOGLE_PLACES_API_KEY') ?? '';
const TM_KEY = Deno.env.get('TICKETMASTER_API_KEY') ?? '';
const BASE = 'https://places.googleapis.com/v1';
const SB_URL = Deno.env.get('SUPABASE_URL') ?? '';
const SERVICE = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

// Per-user daily limits: keep one person (or a bot) from running up the Google bill.
const LIMITS: Record<string, number> = { search: 60, photo: 400, events: 60 };

class LimitError extends Error {}

async function checkLimit(req: Request, kind: string) {
  if (!SB_URL || !SERVICE) return; // not running on Supabase (tests)
  const auth = req.headers.get('Authorization') ?? '';
  const who = await fetch(`${SB_URL}/auth/v1/user`, { headers: { Authorization: auth, apikey: SERVICE } });
  const user = who.ok ? await who.json() : null;
  if (!user?.id) throw new Error('Sign in required');
  const res = await fetch(`${SB_URL}/rest/v1/rpc/bump_usage`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SERVICE, Authorization: `Bearer ${SERVICE}` },
    body: JSON.stringify({ uid: user.id, what: kind }),
  });
  if (!res.ok) return; // never block searches because the counter hiccuped
  const n = Number(await res.json());
  if (n > LIMITS[kind]) throw new LimitError(`Daily limit reached (${LIMITS[kind]} ${kind === 'photo' ? 'photos' : 'searches'}). Try again tomorrow.`);
}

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
  'photos.authorAttributions',
  'attributions',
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
    // Google requires showing who took a photo, and any third-party data providers
    // deno-lint-ignore no-explicit-any
    photoCredits: (p.photos?.[0]?.authorAttributions ?? []).map((a: any) => ({ name: a.displayName ?? '', uri: a.uri ?? '' })),
    // deno-lint-ignore no-explicit-any
    attributions: (p.attributions ?? []).map((a: any) => ({ name: a.provider ?? '', uri: a.providerUri ?? '' })),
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

// ───────────────────────── events (Ticketmaster) ─────────────────────────

async function searchEvents(body: { lat?: number; lng?: number; area?: string; radiusMeters?: number; from?: string; to?: string }) {
  if (!TM_KEY) return { events: [], enabled: false };
  const area = body.area?.trim();
  const center = area ? await geocode(area) : typeof body.lat === 'number' && typeof body.lng === 'number' ? { lat: body.lat, lng: body.lng } : null;
  if (!center) throw new Error('lat/lng or area required');
  const miles = Math.min(Math.max(Math.round((body.radiusMeters ?? 16000) / 1609.34), 1), 100);
  const from = body.from ? new Date(body.from) : new Date();
  const to = body.to ? new Date(body.to) : new Date(from.getTime() + 7 * 86_400_000);
  const iso = (d: Date) => d.toISOString().replace(/\.\d{3}Z$/, 'Z');
  const qs = new URLSearchParams({
    apikey: TM_KEY,
    latlong: `${center.lat},${center.lng}`,
    radius: String(miles),
    unit: 'miles',
    startDateTime: iso(from),
    endDateTime: iso(to),
    sort: 'date,asc',
    size: '50',
  });
  const res = await fetch(`https://app.ticketmaster.com/discovery/v2/events.json?${qs}`);
  if (!res.ok) throw new Error(`Events ${res.status}`);
  const data = await res.json();
  // deno-lint-ignore no-explicit-any
  const events = (data._embedded?.events ?? []).map((e: any) => {
    const v = e._embedded?.venues?.[0];
    const seg = e.classifications?.[0]?.segment?.name ?? 'Event';
    const genre = e.classifications?.[0]?.genre?.name;
    const price = e.priceRanges?.[0];
    // deno-lint-ignore no-explicit-any
    const img = (e.images ?? []).sort((a: any, b: any) => (b.width ?? 0) - (a.width ?? 0))[0]?.url ?? null;
    return {
      id: `tm_${e.id}`,
      name: e.name,
      address: [v?.name, v?.address?.line1, v?.city?.name].filter(Boolean).join(', '),
      lat: v?.location ? Number(v.location.latitude) : null,
      lng: v?.location ? Number(v.location.longitude) : null,
      primaryType: 'event',
      types: ['event', seg.toLowerCase()],
      priceLevel: null,
      priceMin: price?.min ?? null,
      priceMax: price?.max ?? null,
      rating: null,
      ratingCount: 0,
      openNow: null,
      periods: null,
      delivery: null,
      takeout: null,
      dineIn: null,
      vegetarian: null,
      mapsUrl: null,
      photoName: null,
      photoCredits: [],
      attributions: [],
      tag: null,
      group: 'events',
      event: {
        startsAt: e.dates?.start?.dateTime ?? null,
        localDate: e.dates?.start?.localDate ?? null,
        localTime: e.dates?.start?.localTime ?? null,
        url: e.url ?? null,
        image: img,
        segment: seg,
        genre: genre && genre !== 'Undefined' ? genre : null,
        venue: v?.name ?? null,
      },
    };
  });
  return { events, enabled: true };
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
    if (body.action === 'photo') {
      await checkLimit(req, 'photo');
      return json(await photo(body.photoName, body.maxWidthPx));
    }
    if (body.action === 'events') {
      await checkLimit(req, 'events');
      return json(await searchEvents(body));
    }
    await checkLimit(req, 'search');
    if (body.action === 'activities') return json(await searchActivities(body));
    return json({ restaurants: await searchRestaurants(body) });
  } catch (e) {
    const limited = e instanceof LimitError;
    return json({ error: e instanceof Error ? e.message : String(e), limited }, limited ? 429 : 400);
  }
});
