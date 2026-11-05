// Supabase Edge Function: proxies Google Places API (New) so the API key stays server-side.
// Deploy:  supabase functions deploy places
// Secret:  supabase secrets set GOOGLE_PLACES_API_KEY=...   (you type the key yourself)
//
// POST body:
//   { action: "search", lat, lng, radiusMeters?, area?, cuisineType?, maxPages? }
//   { action: "photo", photoName, maxWidthPx? }

const KEY = Deno.env.get('GOOGLE_PLACES_API_KEY') ?? '';
const BASE = 'https://places.googleapis.com/v1';

const FIELDS = [
  'places.id',
  'places.displayName',
  'places.formattedAddress',
  'places.location',
  'places.primaryType',
  'places.types',
  'places.priceLevel',
  'places.rating',
  'places.userRatingCount',
  'places.currentOpeningHours.openNow',
  'places.delivery',
  'places.takeout',
  'places.dineIn',
  'places.servesVegetarianFood',
  'places.googleMapsUri',
  'places.photos.name',
  'nextPageToken',
].join(',');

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

// square box around a point, used as a hard search boundary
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

// deno-lint-ignore no-explicit-any
function normalize(p: any) {
  return {
    id: p.id,
    name: p.displayName?.text ?? 'Unknown',
    address: p.formattedAddress ?? '',
    lat: p.location?.latitude ?? null,
    lng: p.location?.longitude ?? null,
    primaryType: p.primaryType ?? null,
    types: p.types ?? [],
    priceLevel: p.priceLevel in PRICE ? PRICE[p.priceLevel] : null,
    rating: p.rating ?? null,
    ratingCount: p.userRatingCount ?? 0,
    openNow: p.currentOpeningHours?.openNow ?? null,
    delivery: p.delivery ?? null,
    takeout: p.takeout ?? null,
    dineIn: p.dineIn ?? null,
    vegetarian: p.servesVegetarianFood ?? null,
    mapsUrl: p.googleMapsUri ?? null,
    photoName: p.photos?.[0]?.name ?? null,
  };
}

async function search(body: {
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
    if (typeof body.lat !== 'number' || typeof body.lng !== 'number') {
      throw new Error('lat/lng or area required');
    }
    req.locationRestriction = box(body.lat, body.lng, Math.min(body.radiusMeters ?? 8000, 50_000));
  }

  const out: ReturnType<typeof normalize>[] = [];
  let token: string | undefined;
  for (let i = 0; i < pages; i++) {
    const res = await fetch(`${BASE}/places:searchText`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': KEY,
        'X-Goog-FieldMask': FIELDS,
      },
      body: JSON.stringify(token ? { ...req, pageToken: token } : req),
    });
    if (!res.ok) throw new Error(`Places ${res.status}: ${await res.text()}`);
    const data = await res.json();
    for (const p of data.places ?? []) out.push(normalize(p));
    token = data.nextPageToken;
    if (!token) break;
  }

  // de-dupe just in case pages overlap
  const seen = new Set<string>();
  return out.filter((r) => (seen.has(r.id) ? false : (seen.add(r.id), true)));
}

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
    return json({ restaurants: await search(body) });
  } catch (e) {
    return json({ error: e instanceof Error ? e.message : String(e) }, 400);
  }
});
